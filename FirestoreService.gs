/**
 * FirestoreService.gs
 * Core CRUD operations for Firestore collections
 */

/* ==================== STUDENTS ==================== */

/**
 * Get a student by email
 * @param {string} email - Student email
 * @returns {Object|null} Student data or null if not found
 */
function getStudent(email) {
  if (!email) return null;
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  try {
    const doc = firestore.getDocument(`students/${docId}`);
    return doc && doc.obj ? doc.obj : null;
  } catch (e) {
    // Document doesn't exist
    return null;
  }
}

/**
 * Get all students
 * @returns {Array} Array of student objects
 */
function getAllStudents() {
  const firestore = getFirestore();
  const docs = firestore.getDocuments('students');
  return docs.map(doc => doc.obj);
}

/**
 * Get students by grade (for quarter filtering)
 * @param {Array} grades - Array of grade numbers [6,7,10] or [8,9]
 * @returns {Array} Array of student objects
 */
function getStudentsByGrades(grades) {
  const firestore = getFirestore();
  const allStudents = firestore.getDocuments('students');
  return allStudents
    .map(doc => doc.obj)
    .filter(s => grades.includes(Number(s.grade)));
}

/**
 * Create or update a student
 * @param {string} email - Student email (used as document ID)
 * @param {Object} data - Student data object
 * @returns {boolean} Success status
 */
function setStudent(email, data) {
  if (!email) throw new Error('Email is required');
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  
  // Ensure email is stored in the data
  data.email = email.toLowerCase().trim();
  
  firestore.updateDocument(`students/${docId}`, data, true); // true = create if not exists
  return true;
}

/**
 * Update specific fields of a student
 * @param {string} email - Student email
 * @param {Object} fields - Fields to update
 * @returns {boolean} Success status
 */
function updateStudent(email, fields) {
  const current = getStudent(email);
  if (!current) throw new Error(`Student not found: ${email}`);
  
  const updated = Object.assign({}, current, fields);
  return setStudent(email, updated);
}

/**
 * Delete a student
 * @param {string} email - Student email
 * @returns {boolean} Success status
 */
function deleteStudent(email) {
  if (!email) return false;
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  firestore.deleteDocument(`students/${docId}`);
  return true;
}

/**
 * Update a single choice for a student
 * @param {string} email - Student email
 * @param {number} choiceIndex - Choice index (0-3)
 * @param {string} value - Choice value
 * @returns {boolean} Success status
 */
function updateStudentChoice(email, choiceIndex, value) {
  const student = getStudent(email);
  if (!student) throw new Error(`Student not found: ${email}`);
  
  const choices = student.choices || ['', '', '', ''];
  choices[choiceIndex] = value || '';
  
  return updateStudent(email, { choices });
}

/* ==================== STAFF ==================== */

/**
 * Get a staff member by email
 * @param {string} email - Staff email
 * @returns {Object|null} Staff data or null if not found
 */
function getStaffMember(email) {
  if (!email) return null;
  
  // Use cache for fast lookup
  return getCachedStaffMember(email);
}

/**
 * Get all staff members (cached)
 * @returns {Array} Array of staff objects
 */
function getAllStaff() {
  return getCachedStaff();
}

/**
 * Get staff members by role (cached)
 * @param {string} role - 'Super', 'Admin', or 'Staff'
 * @returns {Array} Array of staff objects
 */
function getStaffByRole(role) {
  return getCachedStaffByRole(role);
}

/**
 * Create or update a staff member
 * @param {string} email - Staff email (used as document ID)
 * @param {Object} data - Staff data object
 * @returns {boolean} Success status
 */
function setStaffMember(email, data) {
  if (!email) throw new Error('Email is required');
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  
  // Ensure email is stored in the data
  data.email = email.toLowerCase().trim();
  
  firestore.updateDocument(`staff/${docId}`, data, true);
  
  // Update cache
  updateCachedStaff();
  
  return true;
}

/**
 * Delete a staff member
 * @param {string} email - Staff email
 * @returns {boolean} Success status
 */
function deleteStaffMember(email) {
  if (!email) return false;
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  firestore.deleteDocument(`staff/${docId}`);
  
  // Update cache
  updateCachedStaff();
  
  return true;
}

/* ==================== ACTIVITIES ==================== */

/**
 * Get all activities
 * @returns {Array} Array of activity objects
 */
function getAllActivities() {
  const firestore = getFirestore();
  const docs = firestore.getDocuments('activities');
  return docs.map(doc => doc.obj);
}

/**
 * Get activities for a specific quarter
 * @param {number} quarter - Quarter number (1-4)
 * @returns {Array} Array of activity objects
 */
function getActivitiesForQuarter(quarter) {
  const firestore = getFirestore();
  const allActivities = firestore.getDocuments('activities');
  return allActivities
    .map(doc => doc.obj)
    .filter(a => a.quarters && a.quarters.includes(Number(quarter)));
}

/**
 * Get an activity by project name
 * @param {string} projectName - Project name
 * @returns {Object|null} Activity data or null if not found
 */
function getActivity(projectName) {
  if (!projectName) return null;
  const firestore = getFirestore();
  const docId = _sanitizeProjectName(projectName);
  try {
    const doc = firestore.getDocument(`activities/${docId}`);
    return doc && doc.obj ? doc.obj : null;
  } catch (e) {
    // Document doesn't exist
    return null;
  }
}

/**
 * Create or update an activity
 * @param {string} projectName - Project name (used as document ID)
 * @param {Object} data - Activity data object
 * @returns {boolean} Success status
 */
function setActivity(projectName, data) {
  if (!projectName) throw new Error('Project name is required');
  const firestore = getFirestore();
  const docId = _sanitizeProjectName(projectName);
  
  firestore.updateDocument(`activities/${docId}`, data, true);
  return true;
}

/**
 * Delete an activity
 * @param {string} projectName - Project name
 * @returns {boolean} Success status
 */
function deleteActivity(projectName) {
  if (!projectName) return false;
  const firestore = getFirestore();
  const docId = _sanitizeProjectName(projectName);
  firestore.deleteDocument(`activities/${docId}`);
  return true;
}

/* ==================== ATTENDANCE (Student Subcollections) ==================== */

/**
 * Get attendance record for a specific student on a specific date
 * @param {string} email - Student email
 * @param {string} dateISO - Date in ISO format (yyyy-mm-dd)
 * @param {number} quarter - Quarter number (1-4)
 * @returns {Object|null} Attendance record or null if not found
 */
function getStudentAttendance(email, dateISO, quarter) {
  if (!email || !dateISO) return null;
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  const attendanceId = `${dateISO}-Q${quarter}`;
  const path = `students/${docId}/attendance/${attendanceId}`;
  
  try {
    const doc = firestore.getDocument(path);
    return doc && doc.obj ? doc.obj : null;
  } catch (e) {
    return null;
  }
}

/**
 * Set attendance for a student on a specific date
 * @param {string} email - Student email
 * @param {string} dateISO - Date in ISO format (yyyy-mm-dd)
 * @param {number} quarter - Quarter number (1-4)
 * @param {number} period - Period number
 * @param {number} status - 0 (absent) or 1 (present)
 * @returns {boolean} Success status
 */
function setStudentAttendance(email, dateISO, quarter, period, status) {
  if (!email || !dateISO) throw new Error('Email and date are required');
  
  const firestore = getFirestore();
  const docId = _sanitizeEmail(email);
  const attendanceId = `${dateISO}-Q${quarter}`;
  const path = `students/${docId}/attendance/${attendanceId}`;
  
  const data = {
    date: dateISO,
    quarter: Number(quarter),
    period: Number(period),
    status: Number(status) // 0 = absent, 1 = present
  };
  
  firestore.updateDocument(path, data, true);
  return true;
}

/**
 * Batch set attendance (multiple students)
 * @param {Array} changes - Array of {email, dateISO, quarter, period, status}
 * @returns {Object} Result object with count
 */
function setAttendanceBatch(changes) {
  if (!Array.isArray(changes) || changes.length === 0) {
    return { ok: true, saved: 0 };
  }
  
  changes.forEach(change => {
    setStudentAttendance(
      change.email,
      change.dateISO,
      change.quarter,
      change.period,
      change.status
    );
  });
  
  return { ok: true, saved: changes.length };
}

/**
 * Get attendance for multiple students on a specific date
 * @param {Array} emails - Array of student emails
 * @param {string} dateISO - Date in ISO format
 * @param {number} quarter - Quarter number
 * @returns {Object} Object with email keys and attendance data
 */
function getAttendanceForStudents(emails, dateISO, quarter) {
  const result = {};
  
  emails.forEach(email => {
    const attendance = getStudentAttendance(email, dateISO, quarter);
    result[email] = attendance;
  });
  
  return result;
}

/**
 * Get attendance for a student across multiple dates
 * @param {string} email - Student email
 * @param {Array} datesISO - Array of dates in ISO format
 * @param {number} quarter - Quarter number
 * @returns {Object} Object with date keys and attendance data
 */
function getAttendanceForStudentDates(email, datesISO, quarter) {
  const result = {};
  
  datesISO.forEach(dateISO => {
    const attendance = getStudentAttendance(email, dateISO, quarter);
    result[dateISO] = attendance;
  });
  
  return result;
}

/**
 * Get all absences for a specific date
 * Returns students who are either:
 * - Explicitly marked absent (status: 0)
 * - Not marked at all (no attendance record)
 * @param {number} quarter - Quarter number
 * @param {string} dateISO - Date in ISO format
 * @returns {Array} Array of student objects who are absent
 */
function getAbsencesForDate(quarter, dateISO) {
  // Get all students for this quarter
  const gradesForQuarter = (quarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  const allStudents = getAllStudents();
  const studentsInQuarter = allStudents.filter(s => 
    gradesForQuarter.includes(Number(s.grade)) && 
    s.assignedProject && 
    s.assignedTeacher
  );
  
  // Check attendance for each
  const absences = [];
  studentsInQuarter.forEach(s => {
    const attendance = getStudentAttendance(s.email, dateISO, quarter);
    
    // Absent if: no record OR status === 0
    if (!attendance || attendance.status === 0) {
      absences.push({
        firstName: s.firstName || '',
        lastName: s.lastName || '',
        email: s.email || '',
        grade: s.grade || '',
        teacher: s.assignedTeacher || '',
        project: s.assignedProject || '',
        managebacId: s.managebacId || null
      });
    }
  });
  
  return absences;
}

/**
 * Get the period number for attendance
 * @returns {number} Period number (default 1)
 */
function getAttendancePeriod() {
  const config = getConfig();
  return Number(config.period) || 1;
}

/* ==================== CONFIG ==================== */

/**
 * Get all config settings
 * @returns {Object} Config object
 */
/**
 * Get all config settings
 * @returns {Object} Config object
 */
function getConfig() {
  return getCachedConfig();
}

/**
 * Set a config value
 * @param {string} key - Config key
 * @param {any} value - Config value
 * @returns {boolean} Success status
 */
function setConfigValue(key, value) {
  const firestore = getFirestore();
  const current = getConfigFromFirestore();
  current[key] = value;
  firestore.updateDocument('config/settings', current, true);
  
  // Update cache
  updateCachedConfig();
  
  return true;
}

/**
 * Set multiple config values at once
 * @param {Object} values - Object with key-value pairs
 * @returns {boolean} Success status
 */
function setConfig(values) {
  const firestore = getFirestore();
  const current = getConfigFromFirestore();
  const updated = Object.assign({}, current, values);
  firestore.updateDocument('config/settings', updated, true);
  
  // Update cache
  updateCachedConfig();
  
  return true;
}

/* ==================== HELPERS ==================== */

/**
 * Sanitize email for use as Firestore document ID
 * Firestore document IDs can't contain certain characters
 * @param {string} email - Email address
 * @returns {string} Sanitized email
 */
function _sanitizeEmail(email) {
  return email.toLowerCase().trim().replace(/[\/\.#\$\[\]]/g, '_');
}

/**
 * Sanitize project name for use as Firestore document ID
 * @param {string} projectName - Project name
 * @returns {string} Sanitized project name
 */
function _sanitizeProjectName(projectName) {
  return projectName.trim().replace(/[\/\.#\$\[\]]/g, '_');
}

/* ==================== TEST FUNCTIONS ==================== */

/**
 * Test CRUD operations for students
 */
function testStudentCRUD() {
  Logger.log('=== Testing Student CRUD ===');
  
  // Create
  const testEmail = 'test.student@school.com';
  const testData = {
    firstName: 'Test',
    lastName: 'Student',
    email: testEmail,
    grade: 8,
    choices: ['Robotics', 'Coding', 'Art', ''],
    assignedProject: '',
    assignedTeacher: '',
    assignedLocation: '',
    assignedCode: '',
    assignedQuarter: 1,
    preference: null,
    moveHistory: []
  };
  
  setStudent(testEmail, testData);
  Logger.log('✅ Created test student');
  
  // Read
  const retrieved = getStudent(testEmail);
  Logger.log('✅ Retrieved: ' + JSON.stringify(retrieved));
  
  // Update
  updateStudent(testEmail, { grade: 9 });
  Logger.log('✅ Updated grade to 9');
  
  // Update choice
  updateStudentChoice(testEmail, 0, 'Drama');
  Logger.log('✅ Updated first choice to Drama');
  
  // Delete
  deleteStudent(testEmail);
  Logger.log('✅ Deleted test student');
  
  Logger.log('=== Student CRUD Test Complete ===');
}

/**
 * Test CRUD operations for staff
 */
function testStaffCRUD() {
  Logger.log('=== Testing Staff CRUD ===');
  
  const testEmail = 'test.teacher@school.com';
  const testData = {
    name: 'Test Teacher',
    email: testEmail,
    schoolName: 'Mr. Test',
    role: 'Admin'
  };
  
  setStaffMember(testEmail, testData);
  Logger.log('✅ Created test staff');
  
  const retrieved = getStaffMember(testEmail);
  Logger.log('✅ Retrieved: ' + JSON.stringify(retrieved));
  
  deleteStaffMember(testEmail);
  Logger.log('✅ Deleted test staff');
  
  Logger.log('=== Staff CRUD Test Complete ===');
}

/**
 * Test config operations
 */
function testConfig() {
  Logger.log('=== Testing Config ===');
  
  setConfig({
    acceptingChoices: false,
    currentQuarter: 2,
    instructions: 'Test instructions'
  });
  Logger.log('✅ Set config');
  
  const config = getConfig();
  Logger.log('✅ Retrieved config: ' + JSON.stringify(config));
  
  Logger.log('=== Config Test Complete ===');
}