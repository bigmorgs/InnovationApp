/*
Activity Choices & Attendance Web App
-------------------------------------

A Material 3–styled Google Apps Script web app for managing activity choices, attendance, 
and staff roles with role-based access control.

FEATURES
--------
- Role-based navigation:
  - Super: Can view all menus (Attendance, Absences, Student Choices, Move Students, Admin).
  - Admin: Can view Attendance, Absences, Student Choices.
  - Student: Can view Student Choices only.

- Staff management:
  - Super users can add, edit, and delete other staff members.
  - A Super can only edit their own NAME in the app — cannot change their own email, role, or school, and cannot delete themselves.
  - Ensures at least one Super remains in the staff list at all times.
  - Admin users have no access to the staff list.

- Dropdown choice validation:
  - Move students between activities via a dropdown list populated from the 'Options' sheet.
  - Dynamically clears and repopulates the list when dropdown value changes.

FUN LOADING THEMES
------------------
- The loading overlay now features a random patience-related quote with a corresponding image or inline SVG.
- Themes are stored in a <script type="application/json" id="loading-themes"> block in index.html.
- Each theme includes:
  - "quote" – Quote text
  - "by" – Author/source
  - "alt" – Alt text for the image
  - "src" – URL or inline SVG (as a data URI)
- Inline SVGs:
  - No 404 errors or CORS issues
  - Instant load
  - Keeps the app self-contained

FILE STRUCTURE
--------------
index.html   – Main UI with Material 3 styling and role-based menus
Code.gs      – Google Apps Script backend (data fetching, validation, staff CRUD)

ADDING NEW LOADING THEMES
-------------------------
1. Edit the JSON block with id="loading-themes" in index.html.
2. Add a new object like:
   {
     "quote": "Slow and steady wins the race.",
     "by": "Aesop",
     "alt": "Tortoise",
     "src": "data:image/svg+xml;utf8,<svg ...>"
   }
3. Ensure valid JSON (double quotes, no trailing commas) and URL-encoded SVG if used.

DEPLOYMENT
----------
1. Open the Apps Script editor.
2. Update index.html and Code.gs as needed.
3. Deploy as a Web App:
   - Execute as: Me (developer)
   - Who has access: Anyone with the link (or restricted)
4. Share the link.

NOTES
-----
- Staff editing rules are enforced in both UI and backend.
- Dropdown choice filter clears existing rows before repopulating.
- Test any changes to the JSON themes to ensure JSON.parse() works without errors.
*/



/** CONFIG **/
const SPREADSHEET_ID = '1YfblarTtqHhCjjNRLyskT5zKhoOV42wL5Qg1IZ5Ss3Q';

/** SHEET NAMES **/
const SHEET_STUDENTS    = 'Students';
const SHEET_ACTIVITIES  = 'Activities';
const SHEET_INSTRUCTIONS= 'Instructions';
const SHEET_ASSIGNMENTS = 'Assignments';
const SHEET_DATES       = 'Dates';
const SHEET_STAFF       = 'Staff';
const SHEET_ADMIN       = 'Admin';
const SHEET_ATTENDANCE  = 'Attendance';

/** Utilities **/
function _ss() { return SpreadsheetApp.openById(SPREADSHEET_ID); }

function _getEmailOrThrow() {
  const email = Session.getActiveUser().getEmail();
  if (!email) throw new Error('No user email available. Check web app deployment/access settings.');
  return email.toLowerCase().trim();
}

/** Web app entry **/
function doGet() {
  const tpl = HtmlService.createTemplateFromFile('Index');
  return tpl.evaluate()
    .setTitle('Activity Choices & Attendance')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ------------------------ BOOTSTRAP (role-aware) ------------------------ */

function getBootstrap() {
  const email = _getEmailOrThrow();
  
  // Get user's role from Firestore staff collection
  const staffMember = getStaffMember(email);
  
  if (!staffMember) {
    // Not staff, so they're a student
    return _getStudentBootstrap(email);
  }
  
  // Check role
  const role = (staffMember.role || 'Staff').toLowerCase();
  
  if (role === 'staff') {
    // Staff role: read-only student list
    return _getStaffViewBootstrap(staffMember);
  } else {
    // Admin or Super role
    return _getStaffBootstrap(staffMember, staffMember.role);
  }
}

/* ------------------------ STUDENT BOOTSTRAP ------------------------ */

function _getStudentBootstrap(email) {
  const config = getConfig();
  const editingOpen = config.acceptingChoices || false;
  const instructions = config.instructions || '';
  
  // Get all activities for current quarter
  const currentQuarter = config.currentQuarter || 1;
  const allActivities = getAllActivities();
  const activities = allActivities
    .filter(a => !a.quarters || a.quarters.includes(currentQuarter))
    .map(a => {
      const label = a.location ? `${a.project} — ${a.location}` : a.project;
      return {
        key: a.project,
        label: label,
        project: a.project,
        location: a.location || ''
      };
    });
  
  // Get student record from cache (fast!)
  const allStudents = getCachedStudents();
  let student = allStudents.find(s => s.email === email);
  let missingStudent = false;
  let choices = ['', '', '', ''];
  
  if (!student) {
    // Student not found in cache
    missingStudent = true;
    student = {
      firstName: '',
      lastName: '',
      email: email,
      grade: '',
      sheetRowNumber: null
    };
  } else {
    choices = student.choices || ['', '', '', ''];
    // Ensure we have 4 choices
    while (choices.length < 4) choices.push('');
  }
  
  return {
    role: 'Student',
    instructions,
    editingOpen,
    activities,
    student: {
      firstName: student.firstName || '',
      lastName: student.lastName || '',
      email: student.email || email,
      grade: student.grade || '',
      sheetRowNumber: null // Legacy field, not used anymore
    },
    choices,
    missingStudent
  };
}

/* ------------------------ STAFF BOOTSTRAP ------------------------ */

function _getStaffViewBootstrap(staffMember) {
  const config = getConfig();
  const instructions = config.instructions || '';
  const currentQuarter = config.currentQuarter || 1;
  
  // Get students for current quarter from cache
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  const students = getCachedStudentsByGrades(gradesForQuarter);
  
  // Filter to assigned students only
  const assignedStudents = students.filter(s => s.assignedProject && s.assignedTeacher);
  
  return {
    role: 'Staff',
    staffName: staffMember.name || '',
    schoolName: staffMember.schoolName || '',
    instructions,
    students: assignedStudents.map(s => ({
      firstName: s.firstName || '',
      lastName: s.lastName || '',
      email: s.email || '',
      grade: s.grade || '',
      project: s.assignedProject || '',
      teacher: s.assignedTeacher || '',
      location: s.assignedLocation || ''
    }))
  };
}

function _getStaffBootstrap(staffMember, role) {
  const config = getConfig();
  const instructions = config.instructions || '';
  
  // Get all staff members who are Admin or Super (teachers who take attendance)
  const allStaff = getAllStaff();
  const teachers = allStaff.filter(s => {
    const r = (s.role || '').toLowerCase();
    return r === 'admin' || r === 'super';
  });
  
  return {
    role: role,
    staffName: staffMember.name || '',
    schoolName: staffMember.schoolName || '',
    instructions,
    teachers
  };
}


/** Quick status check for the client before saving student choices */
function getEditingOpen() {
  const config = getConfig();
  return config.acceptingChoices || false;
}

/** Save one choice immediately (students only) **/
function saveChoice(choiceIndex1to4, labelOrEmpty) {
  const config = getConfig();
  if (!config.acceptingChoices) {
    throw new Error('Selections are currently closed by your school. Please try again later.');
  }
  
  const email = _getEmailOrThrow();
  const idx = Number(choiceIndex1to4);
  if (!(idx >= 1 && idx <= 4)) throw new Error('choiceIndex1to4 must be 1..4');
  
  // Get student
  const student = getStudent(email);
  if (!student) throw new Error(`No student record found for: ${email}`);
  
  // Update the specific choice
  const choices = student.choices || ['', '', '', ''];
  while (choices.length < 4) choices.push('');
  
  // Extract just the project name (remove " — Location" if present)
  const projectOnly = labelOrEmpty ? labelOrEmpty.split(' — ')[0].trim() : '';
  choices[idx - 1] = projectOnly;
  
  // Save back to Firestore
  updateStudent(email, { choices });
  
  return { ok: true, savedIndex: idx, value: labelOrEmpty || '' };
}
/* ------------------------ ATTENDANCE (preload + batch save) ------------------------ */
function getAttendanceAll() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember) throw new Error('Not authorized.');
  const role = staffMember.role || 'Admin';
  if (role.toLowerCase() === 'staff') throw new Error('Not authorized.');
  
  // Get today's date info from dates table (fast!)
  const dateRecord = getTodayAttendanceDate();
  
  if (!dateRecord) {
    throw new Error('No attendance date configured for today. Please add dates in the Dates tab.');
  }
  
  const todayISO = dateRecord.date;
  const q = dateRecord.quarter.replace('Q', ''); // "Q2" -> "2"
  const currentQuarter = parseInt(q);
  const gradesForQuarter = dateRecord.grades;
  
  // Get all staff who are teachers
  const allStaff = getAllStaff();
  const teachers = allStaff.filter(s => {
    const r = (s.role || '').toLowerCase();
    return r === 'admin' || r === 'super';
  });
  
  const bySN = {};
  teachers.forEach(t => { 
    bySN[t.schoolName] = { 
      titleLocation: '', 
      students: [], 
      marks: {} 
    }; 
  });
  
  // Get students for this quarter FROM CACHE (fast!)
  const allStudents = getCachedStudentsByGrades(gradesForQuarter);
  const rosterAll = allStudents
    .filter(s => s.assignedTeacher)
    .map(s => ({
      first: s.firstName || '',
      last: s.lastName || '',
      email: s.email || '',
      grade: s.grade || '',
      project: s.assignedProject || '',
      teacher: s.assignedTeacher || '',
      location: s.assignedLocation || '',
      code: s.assignedCode || ''
    }));
  
  // Group students by teacher
  rosterAll.forEach(r => { 
    if (bySN[r.teacher]) {
      bySN[r.teacher].students.push(r); 
    }
  });
  
  // Sort students and determine location
  Object.keys(bySN).forEach(sn => {
    bySN[sn].students.sort((a, b) => 
      a.first.localeCompare(b.first, undefined, { sensitivity: 'base' })
    );
    bySN[sn].titleLocation = _mostCommon_(
      bySN[sn].students.map(s => s.location).filter(Boolean)
    ) || '';
  });
  
  // NO ATTENDANCE LOADING HERE! 
  // Form loads empty - teacher marks attendance which updates cache
  // This makes page load instant!
  
  return {
    teachers,
    date: todayISO,
    datePretty: formatDatePretty(todayISO),
    period: dateRecord.period,
    perTeacher: bySN
  };
}

function saveAttendanceMarksBatch(changes) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember) throw new Error('Not authorized.');
  const role = staffMember.role || 'Admin';
  if (role.toLowerCase() === 'staff') throw new Error('Not authorized.');
  
  if (!Array.isArray(changes) || changes.length === 0) {
    return { ok: true, saved: 0 };
  }
  
  // Get today's date info
  const dateRecord = getTodayAttendanceDate();
  if (!dateRecord) {
    throw new Error('No attendance date configured for today.');
  }
  
  const dateISO = dateRecord.date;
  const quarter = dateRecord.quarter;
  const period = dateRecord.period;
  
  // Update absences cache
  changes.forEach(ch => {
    if (ch.present === false || ch.present === 0) {
      // Mark absent
      markStudentAbsent(dateISO, ch.email);
    } else if (ch.present === true || ch.present === 1) {
      // Mark present
      markStudentPresent(dateISO, ch.email);
    }
  });
  
  Logger.log(`✓ Saved ${changes.length} attendance marks to cache for ${dateISO}`);
  
  // Sync to ManageBac
  try {
    // Build attendance marks for ManageBac
    const marks = changes.map(ch => ({
      email: ch.email,
      date: dateISO,
      period: period,
      status: (ch.present === true || ch.present === 1) ? 1 : 0
    }));
    
    // Send to ManageBac (with retry logic)
    const syncResult = batchSendAttendance(marks, quarter);
    
    if (syncResult.sent > 0) {
      Logger.log(`✓ Synced ${syncResult.sent}/${syncResult.total} to ManageBac`);
    }
    
    if (syncResult.errors && syncResult.errors.length > 0) {
      Logger.log(`⚠ Sync errors: ${syncResult.errors.join(', ')}`);
    }
    
    return { 
      ok: true, 
      saved: changes.length,
      synced: syncResult.sent || 0,
      syncErrors: syncResult.errors || []
    };
    
  } catch (e) {
    // Don't fail the whole operation if ManageBac sync fails
    // Attendance is still saved in cache
    Logger.log(`⚠ ManageBac sync failed: ${e.message}`);
    
    return { 
      ok: true, 
      saved: changes.length,
      synced: 0,
      syncErrors: [e.message]
    };
  }
}

/**
 * Get absences for a specific date (defaults to today)
 * @param {string} dateISO - Optional date in ISO format (yyyy-mm-dd)
 */
function getAbsencesForDateParam(dateISO) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember) throw new Error('Not authorized.');
  const role = staffMember.role || 'Admin';
  const rlc = role.toLowerCase();
  if (rlc !== 'admin' && rlc !== 'super') throw new Error('Not authorized.');
  
  // Get today's date info
  const dateRecord = getTodayAttendanceDate();
  if (!dateRecord) {
    return { 
      headers: ['First Name', 'Last Name', 'Email', 'Grade', 'Teacher', 'Project'], 
      rows: [],
      date: dateISO || 'N/A'
    };
  }
  
  // Use provided date or default to today
  const targetDate = dateISO || dateRecord.date;
  
  // Get absent emails from cache
  const absentEmails = getAbsencesCache(targetDate);
  
  if (absentEmails.length === 0) {
    return { 
      headers: ['First Name', 'Last Name', 'Email', 'Grade', 'Teacher', 'Project'], 
      rows: [],
      date: targetDate
    };
  }
  
  // Get student details from cache
  const allStudents = getCachedStudents();
  
  // Build rows for absent students
  const rows = [];
  absentEmails.forEach(email => {
    const student = allStudents.find(s => s.email === email);
    if (student) {
      rows.push([
        student.firstName || '',
        student.lastName || '',
        student.email || '',
        student.grade || '',
        student.assignedTeacher || '',
        student.assignedProject || ''
      ]);
    }
  });
  
  // Sort by Grade, then Last Name, then First Name
  rows.sort((a, b) => {
    const ga = a[3], gb = b[3];
    const na = Number(ga), nb = Number(gb);
    const gradeCmp = (Number.isFinite(na) && Number.isFinite(nb))
      ? (na - nb)
      : String(ga).localeCompare(String(gb), undefined, { sensitivity: 'base' });
    if (gradeCmp !== 0) return gradeCmp;
    const ln = String(a[1]).localeCompare(String(b[1]), undefined, { sensitivity: 'base' });
    if (ln !== 0) return ln;
    return String(a[0]).localeCompare(String(b[0]), undefined, { sensitivity: 'base' });
  });
  
  return { 
    headers: ['First Name', 'Last Name', 'Email', 'Grade', 'Teacher', 'Project'], 
    rows,
    date: targetDate
  };
}

// Keep the old function for backward compatibility
function getAbsencesToday() {
  return getAbsencesForDateParam(null);
}

/* ------------------------ Show Choices (Assignments publisher) ------------------------ */
/**
 * Unified publisher for assignments view
 * mode can be: true (legacy = super/full), 'super', 'admin', 'student'
 */
function getAssignmentsPublish(mode) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  let role = 'Student';
  if (staffMember) {
    role = staffMember.role || 'Admin';
  }
  
  const roleLc = role.toLowerCase();
  const passed = (typeof mode === 'string') ? mode.toLowerCase() : (mode === true ? 'super' : '');
  const viewer = roleLc === 'student' ? 'student' : (passed || (roleLc === 'super' ? 'super' : 'admin'));
  
  // Get config to determine current quarter
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  
  // Determine which grades are active in this quarter
  // Using the same logic as attendance: odd quarters (Q1, Q3) = grades 8,9
  //                                      even quarters (Q2, Q4) = grades 6,7,10
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  
  // Get students for current quarter from CACHE
  const allStudents = getCachedStudentsByGrades(gradesForQuarter);
  
  // Build table data
  const headers = [
    'First Name', 'Last Name', 'E-mail Address', 'Grade',
    'Assigned Project', 'Teacher', 'Location', 'Code', 'Preference'
  ];
  
  const rows = allStudents.map(s => [
    s.firstName || '',
    s.lastName || '',
    s.email || '',
    s.grade || '',
    s.assignedProject || '',
    s.assignedTeacher || '',
    s.assignedLocation || '',
    s.assignedCode || '',
    s.preference !== null ? String(s.preference) : 'Unassigned'
  ]);
  
  // Apply masking based on viewer
  const HIDE_FOR_STUDENT = ['e-mail address', 'code', 'preference'];
  const isStudentView = (viewer === 'student');
  
  if (viewer === 'super') {
    // Full, unmasked
    return { headers, rows };
  }
  
  // Build masked headers/rows
  const hdrLc = headers.map(h => h.toLowerCase());
  const idxs = headers.map((_, i) => i).filter(i => {
    const name = hdrLc[i];
    return isStudentView ? !HIDE_FOR_STUDENT.includes(name) : true;
  });
  
  const outHeaders = idxs.map(i => headers[i]);
  const outRows = rows.map(r => idxs.map(i => r[i] || ''));
  
  return { headers: outHeaders, rows: outRows };
}

/** Student: own assignment (limited columns) */
/** Student: own assignment (limited columns) */
function getMyAssignment() {
  const email = _getEmailOrThrow();
  
  // Get student from Firestore
  const student = getStudent(email);
  
  if (!student) {
    return {
      headers: ['First Name', 'Last Name', 'E-mail Address', 'Grade', 'Assigned Project', 'Teacher', 'Location'],
      rows: []
    };
  }
  
  const headers = ['First Name', 'Last Name', 'E-mail Address', 'Grade', 'Assigned Project', 'Teacher', 'Location'];
  const row = [
    student.firstName || '',
    student.lastName || '',
    student.email || '',
    student.grade || '',
    student.assignedProject || '',
    student.assignedTeacher || '',
    student.assignedLocation || ''
  ];
  
  return { headers, rows: [row] };
}

/* ------------------------ Admin settings (NEW) ------------------------ */
/** Read config settings from Firestore */
function getAdminSettings() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  const config = getConfig();
  return {
    accepting: config.acceptingChoices || false,
    quarter: config.currentQuarter || 1,
    period: config.period || 1 
  };
}

/** Write config settings to Firestore */
function setAdminSettings(accepting, quarter) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  setConfig({
    acceptingChoices: !!accepting,
    currentQuarter: Number(quarter) || 1
  });
  
  return { ok: true };
}

/** Run the assignment sorter (button) */
function runAssignmentsNow() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  assignProjectsFair();
  
  // No need to sync attendance matrix anymore - it's in Firestore
  
  return { ok: true };
}

/* ------------------------ Move Students API ------------------------ */

/** Returns students, project options, and per-student change history. Super only. */
function getMoveStudentsBundle() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Get current quarter and filter students from CACHE
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  
  const allStudents = getCachedStudentsByGrades(gradesForQuarter);
  const students = allStudents
    .map(s => ({
      first: s.firstName || '',
      last: s.lastName || '',
      email: s.email || '',
      grade: s.grade || '',
      project: s.assignedProject || '',
      teacher: s.assignedTeacher || '',
      location: s.assignedLocation || '',
      code: s.assignedCode || ''
    }));
  
  // Get available projects for this quarter
  const allActivities = getAllActivities();
  const projects = allActivities
    .filter(a => !a.quarters || a.quarters.includes(currentQuarter))
    .map(a => a.project)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  
  // Build histories from moveHistory field
  const histories = {};
  allStudents
    .filter(s => gradesForQuarter.includes(Number(s.grade)))
    .forEach(s => {
      const hist = (s.moveHistory || [])
        .filter(h => h.quarter === currentQuarter) // Only show moves for current quarter
        .map(h => ({
          date: _formatMoveDate(h.date),
          project: h.project || ''
        }))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); // newest first
      histories[s.email] = hist;
    });
  
  return { students, projects, histories };
}

// Helper to format Firestore timestamp to ISO date string
function _formatMoveDate(dateVal) {
  if (!dateVal) return '';
  
  // If it's already a string, return it
  if (typeof dateVal === 'string') return dateVal;
  
  // If it's a Firestore timestamp object with seconds
  if (dateVal.seconds) {
    const d = new Date(dateVal.seconds * 1000);
    return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  
  // If it's a Date object
  if (dateVal instanceof Date) {
    return Utilities.formatDate(dateVal, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  
  return '';
}

/**
 * Move a student to a new project.
 * - Updates assigned fields from Activities
 * - Appends to moveHistory if this is the first change today for this quarter
 * Super only.
 */
function setStudentNewProject(email, newProjectRaw) {
  const callerEmail = _getEmailOrThrow();
  const staffMember = getStaffMember(callerEmail);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  const newProject = (newProjectRaw || '').toString().trim();
  if (!newProject) throw new Error('Please choose a project.');
  
  // Get student
  const student = getStudent(email);
  if (!student) throw new Error(`Student not found: ${email}`);
  
  const currentAssigned = (student.assignedProject || '').trim();
  
  // No-op if same project
  if (_norm(currentAssigned) === _norm(newProject)) {
    return _moveReturnPayloadFS(student);
  }
  
  // Get current quarter
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  
  // Lookup project info from activities
  const allActivities = getAllActivities();
  const activity = allActivities.find(a => 
    _norm(a.project) === _norm(newProject)
  );
  
  if (!activity) throw new Error(`Project not found in Activities: "${newProject}"`);
  
  // Handle move history - FIXED LOGIC
  const todayIso = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  let moveHistory = student.moveHistory || [];
  
  // Only log if:
  // 1. Student has a current assignment (not blank)
  // 2. We haven't already logged THIS EXACT MOVE today for this quarter
  if (currentAssigned) {
    // Check if we already logged the CURRENT assignment today
    const alreadyLoggedToday = moveHistory.some(h => 
      h.quarter === currentQuarter && 
      _formatMoveDate(h.date) === todayIso &&
      _norm(h.project) === _norm(currentAssigned)  // <-- KEY FIX: check the project too!
    );
    
    if (!alreadyLoggedToday) {
      // Log the PREVIOUS assignment before changing
      moveHistory.push({
        date: todayIso,
        project: currentAssigned,
        quarter: currentQuarter
      });
    }
  }
  
  // Update student with new assignment
  updateStudent(email, {
    assignedProject: activity.project || newProject,
    assignedTeacher: activity.teacher || '',
    assignedLocation: _combineTL(activity.teacher, activity.location),
    assignedCode: activity.code || '',
    assignedQuarter: currentQuarter,
    moveHistory: moveHistory
  });
  
  // Get updated student for return
  const updatedStudent = getStudent(email);
  return _moveReturnPayloadFS(updatedStudent);
}

/**
 * Compose return payload for move operation
 */
function _moveReturnPayloadFS(student) {
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  
  const studentData = {
    first: student.firstName || '',
    last: student.lastName || '',
    email: student.email || '',
    grade: student.grade || '',
    project: student.assignedProject || '',
    teacher: student.assignedTeacher || '',
    location: student.assignedLocation || '',
    code: student.assignedCode || ''
  };
  
  // Build history for current quarter only
  const history = (student.moveHistory || [])
    .filter(h => h.quarter === currentQuarter)
    .map(h => ({
      date: _formatMoveDate(h.date),
      project: h.project || ''
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  
  return { ok: true, student: studentData, history };
}

/* ------------------------ Absences (today) ------------------------ */
/** Return students who are NOT marked present for today's date.
 * This includes students explicitly marked absent AND students not yet marked.
 * Sorted by Grade, then Last Name, then First Name.
 * Admin or Super only.
 */

/** ---------------- STAFF EDITOR: SUPER RULES (self: name-only) ---------------- **/
function getStaffListForEditor() {
  const callerEmail = _getEmailOrThrow();
  const staffMember = getStaffMember(callerEmail);
  
  if (!staffMember) {
    throw new Error('Not authorized.');
  }
  
  const role = staffMember.role || 'Staff';
  
  // Get all staff from Firestore
  const allStaff = getAllStaff();
  
  // Convert to table format for UI
  const headers = ['Name', 'Email', 'School Name', 'Role'];
  const rows = allStaff.map(s => [
    s.name || '',
    s.email || '',
    s.schoolName || '',
    s.role || 'Admin'
  ]);
  
  return { headers, rows, role, callerEmail };
}

/**
 * Saves staff changes from the UI.
 * Payload: { upserts: [{originalEmail?, email, name, schoolName, role}], deletes: [email,...] }
 *
 * Rules:
 * - Caller must be Super.
 * - Super can add/edit/delete OTHER rows freely (full fields).
 * - Super may edit ONLY THEIR OWN Name (no self email/role/school change).
 * - Super may NOT delete themself.
 * - Disallows duplicate emails.
 * - Disallows conflicting delete+upsert on the same original email.
 */
function saveStaffChanges(payload) {
  const callerEmail = _getEmailOrThrow().toLowerCase().trim();
  const staffMember = getStaffMember(callerEmail);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }

  const upserts = Array.isArray(payload && payload.upserts) ? payload.upserts : [];
  const deletes = Array.isArray(payload && payload.deletes) ? payload.deletes : [];

  // Guard: cannot delete self
  if (deletes.some(e => e.toLowerCase().trim() === callerEmail)) {
    throw new Error('You cannot delete your own user from within the app.');
  }

  // Guard: no conflicting delete+upsert of the same row
  const deleteSet = new Set(deletes.map(e => e.toLowerCase().trim()));
  for (const u of upserts) {
    const orig = (u.originalEmail || u.email || '').toLowerCase().trim();
    if (deleteSet.has(orig)) {
      throw new Error(`Conflict: you are trying to delete and update ${orig} in the same save.`);
    }
  }

  // Helper: check for duplicate emails
  function assertNoDuplicateEmail(targetEmail, exceptEmail) {
    const emailLc = targetEmail.toLowerCase().trim();
    if (!emailLc) throw new Error('Email cannot be blank.');
    
    const existing = getStaffMember(emailLc);
    if (existing && emailLc !== (exceptEmail || '').toLowerCase().trim()) {
      throw new Error(`Another staff member already uses the email "${targetEmail}".`);
    }
  }

  // 1) Apply deletes
  for (const e of deletes) {
    const emailLc = e.toLowerCase().trim();
    if (!emailLc) continue;
    deleteStaffMember(emailLc);
  }

  // 2) Apply upserts
  for (const u of upserts) {
    const originalEmail = (u.originalEmail || u.email || '').toLowerCase().trim();
    const targetEmail = (u.email || '').toLowerCase().trim();
    
    const isSelfTarget = originalEmail === callerEmail || targetEmail === callerEmail;

    if (isSelfTarget) {
      // Self: ONLY name may change
      const current = getStaffMember(callerEmail);
      if (!current) throw new Error('Your own staff record was not found.');

      if (u.email && u.email.toLowerCase().trim() !== callerEmail) {
        throw new Error('You cannot change your own email in the app.');
      }
      if (u.role && u.role.toLowerCase() !== current.role.toLowerCase()) {
        throw new Error('You cannot change your own role in the app.');
      }
      if (typeof u.schoolName !== 'undefined' && u.schoolName !== current.schoolName) {
        throw new Error('You cannot change your own school name in the app.');
      }

      // Apply name change only
      if (typeof u.name !== 'undefined' && u.name !== current.name) {
        updateStaffMember(callerEmail, { name: u.name });
      }
      continue;
    }

    // Editing/adding someone else
    const newEmail = targetEmail;
    const newName = u.name || '';
    const newSchool = u.schoolName || '';
    const newRole = u.role || 'Admin';

    // If changing email, check for duplicates
    if (originalEmail && originalEmail !== newEmail) {
      assertNoDuplicateEmail(newEmail, originalEmail);
      // Delete old email, create new
      deleteStaffMember(originalEmail);
    } else if (!originalEmail) {
      // New staff member
      assertNoDuplicateEmail(newEmail, null);
    }

    // Create or update
    setStaffMember(newEmail, {
      name: newName,
      email: newEmail,
      schoolName: newSchool,
      role: newRole
    });
  }

  // Defensive: ensure at least one Super remains
  const allStaff = getAllStaff();
  const hasAnySuper = allStaff.some(s => s.role.toLowerCase() === 'super');
  if (!hasAnySuper) {
    throw new Error('There must always be at least one Super in the staff list.');
  }

  // Refresh cache after all changes
  updateCachedStaff();

  return { ok: true };
}

/**
 * Update specific fields of a staff member
 * @param {string} email - Staff email
 * @param {Object} fields - Fields to update
 * @returns {boolean} Success status
 */
function updateStaffMember(email, fields) {
  const current = getStaffMember(email);
  if (!current) throw new Error(`Staff member not found: ${email}`);
  
  const updated = Object.assign({}, current, fields);
  return setStaffMember(email, updated);
}

/* ------------------------ DATES MANAGEMENT (Super only) ------------------------ */

/**
 * Get all dates for the Dates UI table
 * Super only
 */
function getDatesForTable() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Force refresh from Firestore (don't trust cache)
  const dates = getAllDatesFromFirestore();
  
  // Convert to table format
  const rows = dates.map(d => [
    d.date,                           // Date (YYYY-MM-DD)
    d.quarter,                        // Quarter (Q1, Q2, etc)
    d.grades.join(', '),              // Grades (6, 7, 10)
    d.period,                         // Period (1, 2, 3)
    d.day || ''                       // Day (optional number)
  ]);
  
  return {
    headers: ['Date', 'Quarter', 'Grades', 'Period', 'Day'],
    rows: rows
  };
}

/**
 * Save a date (add or update)
 * @param {Object} dateData - Object with date, quarter, grades (string), period, day
 * Super only
 */
function saveDate(dateData) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Validate
  if (!dateData.date || !isValidDateFormat(dateData.date)) {
    throw new Error('Invalid date format. Use YYYY-MM-DD');
  }
  
  if (!dateData.quarter) {
    throw new Error('Quarter is required');
  }
  
  if (!dateData.grades) {
    throw new Error('Grades are required');
  }
  
  // Parse grades string to array
  const gradesStr = dateData.grades.toString().trim();
  const gradesArray = gradesStr.split(',')
    .map(g => parseInt(g.trim()))
    .filter(g => !isNaN(g) && g >= 6 && g <= 10);
  
  if (gradesArray.length === 0) {
    throw new Error('Invalid grades. Must be numbers between 6-10, comma separated');
  }
  
  const period = parseInt(dateData.period);
  if (isNaN(period) || period < 1) {
    throw new Error('Period must be a positive number');
  }
  
  // Parse day (optional)
  let day = null;
  if (dateData.day) {
    const dayNum = parseInt(dateData.day);
    if (!isNaN(dayNum)) {
      day = dayNum;
    }
  }
  
  // Save to Firestore
  const dateObj = {
    date: dateData.date,
    quarter: dateData.quarter,
    grades: gradesArray,
    period: period,
    day: day
  };
  
  setDateInFirestore(dateObj);
  
  return { ok: true };
}

/**
 * Delete a specific date
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * Super only
 */
function deleteDate(dateISO) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  deleteDateFromFirestore(dateISO);
  return { ok: true };
}

/**
 * Delete all dates (with confirmation)
 * Super only
 */
function deleteAllDates() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  const count = deleteAllDatesFromFirestore();
  return { ok: true, count: count };
}

/**
 * Upload dates from CSV
 * CSV format (flexible - with or without header):
 *   date,quarter,grade_a,grade_b,grade_c,period
 *   OR
 *   quarter,date,grade_a,grade_b,grade_c,period
 * 
 * Date formats accepted:
 *   - YYYY-MM-DD (e.g., 2026-01-15)
 *   - M/D/YYYY (e.g., 1/15/2026)
 *   - MM/DD/YYYY (e.g., 01/15/2026)
 *   - Google Sheets date number
 * 
 * @param {string} csvContent - CSV file content
 * Super only
 */
function uploadDatesCsv(csvContent) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Parse CSV
  const lines = csvContent.trim().split('\n');
  if (lines.length < 1) {
    throw new Error('CSV file is empty');
  }
  
  const dates = [];
  const errors = [];
  let startLine = 0;
  
  // Check if first line is a header (contains "date" or "quarter")
  const firstLine = lines[0].toLowerCase();
  if (firstLine.includes('date') || firstLine.includes('quarter')) {
    startLine = 1; // Skip header
  }
  
  // Detect column order from first data line
  let columnOrder = 'date-first'; // default
  if (lines.length > startLine) {
    const firstDataLine = lines[startLine].split(',').map(p => p.trim().replace(/^"+|"+$/g, ''));
    // If first column looks like a quarter (Q1, Q2, etc), assume quarter-first
    if (firstDataLine[0].match(/^Q[1-4]$/i)) {
      columnOrder = 'quarter-first';
    }
  }
  
  // Process data lines
  for (let i = startLine; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];
    
    // Skip empty lines
    if (!line.trim()) continue;
    
    // Parse CSV line and clean quotes
    const parts = line.split(',').map(p => {
      // Remove surrounding quotes (single or multiple)
      return p.trim().replace(/^"+|"+$/g, '');
    });
    
    if (parts.length < 6) {
      errors.push(`Line ${lineNum}: Not enough columns (expected at least 6, got ${parts.length})`);
      continue;
    }
    
    // Extract fields based on column order
    let dateRaw, quarter, gradeA, gradeB, gradeC, period, day;
    
    if (columnOrder === 'quarter-first') {
      quarter = parts[0];
      dateRaw = parts[1];
      gradeA = parts[2];
      gradeB = parts[3];
      gradeC = parts[4];
      period = parts[5];
      day = parts[6]; // Optional 7th column
    } else {
      dateRaw = parts[0];
      quarter = parts[1];
      gradeA = parts[2];
      gradeB = parts[3];
      gradeC = parts[4];
      period = parts[5];
      day = parts[6]; // Optional 7th column
    }
    
    // Convert date to YYYY-MM-DD format
    const dateISO = parseFlexibleDate(dateRaw);
    if (!dateISO) {
      errors.push(`Line ${lineNum}: Invalid date "${dateRaw}" (use YYYY-MM-DD or DD/MM/YYYY)`);
      continue;
    }
    
    Logger.log(`Line ${lineNum}: "${dateRaw}" → "${dateISO}" (Q${quarter}, grades ${gradeA},${gradeB},${gradeC}, period ${period}, day ${day})`);
    
    // Validate quarter
    if (!quarter || !quarter.match(/^Q[1-4]$/i)) {
      errors.push(`Line ${lineNum}: Invalid quarter "${quarter}" (use Q1-Q4)`);
      continue;
    }
    
    // Parse grades
    const grades = [];
    [gradeA, gradeB, gradeC].forEach(g => {
      const grade = parseInt(g);
      if (!isNaN(grade) && grade >= 6 && grade <= 10) {
        grades.push(grade);
      }
    });
    
    if (grades.length === 0) {
      errors.push(`Line ${lineNum}: No valid grades (must be 6-10)`);
      continue;
    }
    
    // Parse period
    const periodNum = parseInt(period);
    if (isNaN(periodNum) || periodNum < 1) {
      errors.push(`Line ${lineNum}: Invalid period "${period}" (must be positive number)`);
      continue;
    }
    
    // Parse day (optional)
    let dayNum = null;
    if (day) {
      const parsed = parseInt(day);
      if (!isNaN(parsed)) {
        dayNum = parsed;
      }
    }
    
    dates.push({
      date: dateISO,
      quarter: quarter.toUpperCase(),
      grades: grades,
      period: periodNum,
      day: dayNum
    });
  }
  
  if (errors.length > 0 && dates.length === 0) {
    throw new Error('CSV parsing failed:\n' + errors.slice(0, 10).join('\n') + 
                    (errors.length > 10 ? `\n... and ${errors.length - 10} more errors` : ''));
  }
  
  // Delete all existing dates first
  deleteAllDatesFromFirestore();
  
  // Import new dates
  const results = batchImportDates(dates);
  
  return {
    ok: true,
    imported: results.success,
    total: dates.length,
    errors: errors.concat(results.errors)
  };
}

/**
 * Parse flexible date formats and return YYYY-MM-DD
 * Accepts:
 *   - YYYY-MM-DD (2026-01-15)
 *   - DD/MM/YYYY (25/08/2025) - European format
 *   - M/D/YYYY (1/15/2026) - US format (only if day <= 12)
 *   - MM/DD/YYYY (01/15/2026) - US format (only if day <= 12)
 *   - Google Sheets date number (serial date)
 * @param {string} dateStr - Date string
 * @returns {string|null} Date in YYYY-MM-DD format or null if invalid
 */
function parseFlexibleDate(dateStr) {
  if (!dateStr) return null;
  
  const str = dateStr.toString().trim();
  
  // Already in YYYY-MM-DD format
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    if (isValidDateFormat(str)) {
      return str;
    }
  }
  
  // DD/MM/YYYY or MM/DD/YYYY or M/D/YYYY format
  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const first = parseInt(slashMatch[1]);
    const second = parseInt(slashMatch[2]);
    const year = slashMatch[3];
    
    // Determine if DD/MM/YYYY or MM/DD/YYYY
    // If first number > 12, it must be DD/MM/YYYY (European)
    // If second number > 12, it must be MM/DD/YYYY (US)
    // If both <= 12, prefer DD/MM/YYYY (more common internationally)
    
    let day, month;
    
    if (first > 12) {
      // Must be DD/MM/YYYY
      day = first;
      month = second;
    } else if (second > 12) {
      // Must be MM/DD/YYYY
      month = first;
      day = second;
    } else {
      // Ambiguous - prefer DD/MM/YYYY (European/Australian format)
      // This is more common internationally
      day = first;
      month = second;
    }
    
    const dayStr = String(day).padStart(2, '0');
    const monthStr = String(month).padStart(2, '0');
    const dateISO = `${year}-${monthStr}-${dayStr}`;
    
    if (isValidDateFormat(dateISO)) {
      return dateISO;
    }
  }
  
  // Google Sheets serial date number (days since 1899-12-30)
  const num = parseFloat(str);
  if (!isNaN(num) && num > 0) {
    try {
      // Convert serial date to JavaScript Date
      const baseDate = new Date(1899, 11, 30); // Dec 30, 1899
      const date = new Date(baseDate.getTime() + num * 24 * 60 * 60 * 1000);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    } catch (e) {
      // Not a valid date number
    }
  }
  
  return null;
}

/* ------------------------ CLASSES MANAGEMENT (Super only) ------------------------ */

/**
 * Fetch all classes from ManageBac
 * Super only
 */
function fetchManageBacClasses() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Fetch from ManageBac API
  const classes = fetchClassesFromManageBac();
  
  // Convert to table format
  const rows = classes.map(c => [
    c.id,                      // ManageBac ID
    c.name,                    // Class name
    c.gradeOriginal || '',     // Original grade string
    c.grade || '',             // Extracted grade number
    c.program || ''            // Program (IB Middle Years, etc)
  ]);
  
  return {
    headers: ['ID', 'Name', 'Grade String', 'Grade', 'Program'],
    rows: rows
  };
}

/**
 * Get currently selected innovation classes
 * Super only
 */
function getSelectedClasses() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  const classes = getCachedClasses();
  
  return {
    classes: classes
  };
}

/**
 * Save selected classes with grade and quarter assignments
 * @param {Array} selectedClasses - Array of class objects with assignments
 * Super only
 */
function saveSelectedClasses(selectedClasses) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Validate structure
  if (!Array.isArray(selectedClasses)) {
    throw new Error('Selected classes must be an array');
  }
  
  // Validate each class
  selectedClasses.forEach((c, index) => {
    if (!c.managebacId) {
      throw new Error(`Class ${index + 1}: Missing managebacId`);
    }
    if (!c.name) {
      throw new Error(`Class ${index + 1}: Missing name`);
    }
    if (!Array.isArray(c.grades) || c.grades.length === 0) {
      throw new Error(`Class ${index + 1}: Must have at least one grade assigned`);
    }
    if (!Array.isArray(c.quarters) || c.quarters.length === 0) {
      throw new Error(`Class ${index + 1}: Must have at least one quarter assigned`);
    }
  });
  
  // Save to Firestore
  saveSelectedClassesToFirestore(selectedClasses);
  
  return { ok: true, saved: selectedClasses.length };
}

/**
 * Remove all selected classes
 * Super only
 */
function clearSelectedClasses() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  clearAllClassesFromFirestore();
  return { ok: true };
}

/**
 * Manually sync attendance to ManageBac for a specific date
 * Useful for testing or re-syncing if initial sync failed
 * @param {string} dateISO - Date in YYYY-MM-DD format (optional, defaults to today)
 * Super only
 */
function manualSyncAttendance(dateISO) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Not authorized.');
  }
  
  // Get date record
  const targetDate = dateISO || getTodayAttendanceDate().date;
  const dateRecord = getDateRecord(targetDate);
  
  if (!dateRecord) {
    throw new Error(`No date record found for ${targetDate}`);
  }
  
  Logger.log(`=== MANUAL SYNC FOR ${targetDate} ===`);
  
  // Get all attendance marks for this date
  const marks = getAttendanceMarksForDate(
    dateRecord.date,
    dateRecord.quarter,
    dateRecord.period
  );
  
  if (marks.length === 0) {
    return {
      ok: true,
      message: 'No attendance marks to sync',
      date: targetDate
    };
  }
  
  // Send to ManageBac
  const result = batchSendAttendance(marks, dateRecord.quarter);
  
  return {
    ok: result.sent > 0,
    date: targetDate,
    total: result.total,
    sent: result.sent,
    failed: result.failed,
    classes: result.classes,
    errors: result.errors || []
  };
}

/* ------------------------ Attendance helpers ------------------------ */

function _getUserRoleProfile_(ss, email) {
  const sh = ss.getSheetByName(SHEET_STAFF);
  if (!sh) return { role: 'Student', staffName: '', schoolName: '' };

  const vals = sh.getDataRange().getDisplayValues();
  const hdr = vals[0].map(x=> (x||'').toString().trim().toLowerCase());
  const rows = vals.slice(1);
  const H = _mapHeaders_(hdr, ['name','email','school name','role']);

  const r = rows.find(x => (x[H['email']]||'').toString().trim().toLowerCase() === (email||'').toLowerCase());
  if (!r) return { role: 'Student', staffName: '', schoolName: '' };

  const roleRaw = (r[H['role']]||'').toString().trim().toLowerCase();

  // Only “admin” or “super” are privileged. Everything else => “Student”.
  let role = 'Student';
  if (roleRaw === 'admin') role = 'Admin';
  else if (roleRaw === 'super') role = 'Super';

  return {
    role,
    staffName: (r[H['name']]||'').toString().trim(),
    schoolName: (r[H['school name']]||'').toString().trim()
  };
}




function _listTeachers_(ss) {
  const sh = ss.getSheetByName(SHEET_STAFF);
  if (!sh) return [];
  const vals = sh.getDataRange().getDisplayValues();
  const hdr = vals[0].map(x=> (x||'').toString().trim().toLowerCase());
  const rows = vals.slice(1);
  const H = _mapHeaders_(hdr, ['name','email','school name','role']);

  return rows
    .map(r => ({
      name: (r[H['name']]||'').toString().trim(),
      email: (r[H['email']]||'').toString().trim(),
      schoolName: (r[H['school name']]||'').toString().trim(),
      role: (r[H['role']]||'').toString().trim()
    }))
    .filter(t => t.schoolName && t.role && t.role.toLowerCase() !== 'student');
}


function _getActiveQuarter_(ss) {
  const sh = ss.getSheetByName(SHEET_ADMIN);
  if (!sh) return 1;
  const v = sh.getRange('B2').getValue();
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function _getDatesForQuarter_(ss, qNum) {
  const sh = ss.getSheetByName(SHEET_DATES);
  if (!sh) return [];
  const vals = sh.getDataRange().getValues(); // Date objects
  const hdr = vals[0].map(x=> (x||'').toString().trim().toLowerCase());
  const rows = vals.slice(1);
  const H = _mapHeaders_(hdr, ['quarter','dates','day']);
  return rows
    .filter(r => Number(r[H['quarter']]) === Number(qNum))
    .map(r => r[H['dates']])
    .filter(d => d instanceof Date)
    .sort((a,b)=> a - b);
}


/**
 * Assign students to projects fairly with per-teacher capacities.
 * Maximizes 1st choices, then 2nd, then 3rd, then 4th.
 * Reads from Firestore: students, activities, config
 * Writes to Firestore: updates student assignments
 */
function assignProjectsFair() {
  // Get current quarter and determine which grades to process
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  
  Logger.log(`Running assignment for Quarter ${currentQuarter}, Grades: ${gradesForQuarter.join(', ')}`);
  
  // ---- Load Activities for this quarter ----
  const allActivities = getAllActivities();
  const activities = allActivities.filter(a => 
    !a.quarters || a.quarters.includes(currentQuarter)
  );
  
  if (activities.length === 0) {
    throw new Error(`No activities found for Quarter ${currentQuarter}`);
  }
  
  const projectInfo = {};
  const teacherCapacity = {};
  
  activities.forEach(a => {
    const project = (a.project || '').trim();
    if (!project) return;
    
    const teacher = (a.teacher || '').trim();
    const location = (a.location || '').trim();
    const code = (a.code || '').trim();
    const max = Number(a.max) || 0;
    
    if (teacher) {
      teacherCapacity[teacher] = Math.max(teacherCapacity[teacher] || 0, max);
    }
    
    const key = _norm(project);
    if (!(key in projectInfo)) {
      projectInfo[key] = { project, teacher, location, code };
    }
  });
  
  // ---- Load Students from CACHE (fast!) ----
  const students = getCachedStudentsByGrades(gradesForQuarter);
  
  if (students.length === 0) {
    Logger.log(`No students found for grades ${gradesForQuarter.join(', ')}`);
    return;
  }
  
  Logger.log(`Processing ${students.length} students`);
  
  // Deterministic, fair tie-break order by email hash
  const shuffledOrder = students
    .map((s, idx) => ({ idx, key: _hashEmailKey(s.email) }))
    .sort((a, b) => a.key - b.key)
    .map(o => o.idx);
  
  const capacity = Object.assign({}, teacherCapacity);
  const assigned = new Array(students.length).fill(null); // {project, teacher, pref, location, code}
  
  // Passes: 1..4 preferences
  for (let pref = 1; pref <= 4; pref++) {
    for (const si of shuffledOrder) {
      if (assigned[si]) continue;
      const s = students[si];
      const choices = s.choices || [];
      const projectName = choices[pref - 1];
      if (!projectName) continue;
      
      const pKey = _norm(projectName);
      const info = projectInfo[pKey];
      if (!info || !info.teacher) continue;
      
      const t = info.teacher;
      if ((capacity[t] || 0) <= 0) continue;
      
      capacity[t] = (capacity[t] || 0) - 1;
      assigned[si] = {
        project: info.project || projectName,
        teacher: t,
        pref,
        location: _combineTL(info.teacher, info.location),
        code: info.code || ''
      };
    }
  }
  
  // ---- Write assignments back to Firestore ----
  let placed = 0;
  let unplaced = 0;
  
  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    if (assigned[i]) {
      const a = assigned[i];
      updateStudent(s.email, {
        assignedProject: a.project,
        assignedTeacher: a.teacher,
        assignedLocation: a.location,
        assignedCode: a.code,
        preference: a.pref,
        assignedQuarter: currentQuarter
      });
      placed++;
    } else {
      updateStudent(s.email, {
        assignedProject: '',
        assignedTeacher: '',
        assignedLocation: '',
        assignedCode: '',
        preference: null,
        assignedQuarter: currentQuarter
      });
      unplaced++;
    }
  }
  
  Logger.log(`Assignment complete: ${placed} placed, ${unplaced} unplaced`);
  
  // Show toast notification
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  ss.toast(`Assigned ${placed}/${students.length}. Unassigned: ${unplaced}`, 'Assignment complete', 7);
}

/* === helpers used above (same as earlier) === */
function _ensureSheet(ss, name) { let sh = ss.getSheetByName(name); if (!sh) sh = ss.insertSheet(name); return sh; }
function _headerMapCI(headersRow) { const map = {}; (headersRow||[]).forEach((h,i)=>{ const k=_norm(h); if(k && !(k in map)) map[k]=i; }); return map; }
function _mustHave(map, names) { const missing = names.map(_norm).filter(k => !(k in map)); if (missing.length) throw new Error('Missing required columns: ' + missing.join(', ')); }
function _getValCI(rowArr, map, headerName) { const k=_norm(headerName); return (k in map) ? (rowArr[map[k]] || '') : ''; }
function _norm(s){ return (s||'').toString().trim().toLowerCase().replace(/\s+/g,' '); }
function _leftOfDash(label){ const v=(label||'').toString().trim(); if(!v) return ''; const em=v.indexOf(' — '); if(em>=0) return v.substring(0,em).trim(); const hy=v.indexOf(' - '); if(hy>=0) return v.substring(0,hy).trim(); return v; }
function _combineTL(teacher, location){ const t=(teacher||'').trim(), l=(location||'').trim(); if(t && l) return `${t} - ${l}`; return t || l; }
function _hashEmailKey(email){ const s=(email||'').toString(); let h=0; for(let i=0;i<s.length;i++){ h=(h*31 + s.charCodeAt(i))|0; } return (h>>>0)/0xFFFFFFFF; }

/* Small utilities */
function _mapHeaders_(hdr, names /*lowercase*/) { const m={}; hdr.forEach((h,i)=> m[h]=i); return m; }
function _toISO_(d) { const yy=d.getFullYear(), mm=String(d.getMonth()+1).padStart(2,'0'), dd=String(d.getDate()).padStart(2,'0'); return `${yy}-${mm}-${dd}`; }
function _toPretty_(d) { const dd=String(d.getDate()).padStart(2,'0'); const m=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]; const yy=String(d.getFullYear()).slice(-2); return `${dd} ${m} ${yy}`; }
function _parseISO_(s) { const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim()); return m ? new Date(+m[1], +m[2]-1, +m[3]) : null; }
function _dateOnly_(d){ return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function _mostCommon_(arr){ const c=new Map(); arr.forEach(v=>c.set(v,(c.get(v)||0)+1)); let b='',n=-1; for (const [k,v] of c){ if(v>n){b=k;n=v;} } return b; }

