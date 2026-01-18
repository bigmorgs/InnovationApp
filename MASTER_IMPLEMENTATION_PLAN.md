# 🚀 MASTER IMPLEMENTATION PLAN - Innovation Activity Management System

## 📊 SYSTEM OVERVIEW

### Current Status: Phase 2 Complete ✅
- ✅ Dates Management (CSV upload, CRUD, cache)
- ✅ Classes Management (ManageBac sync, configuration)
- ✅ Attendance (daily marking, ManageBac sync, cache optimization)
- ✅ Staff Management (CRUD, caching)
- ✅ Config Management (caching)

### Next: Phase 3 - Assignment History & Activity Management

---

## 🎯 PHASE 3: ASSIGNMENT HISTORY & ACTIVITY MANAGEMENT

### Business Requirements

1. **Activities (Projects) Management**
   - Add/Edit/Archive activities
   - Auto-generate unique codes
   - Never delete (archive flag)
   - Track max students, teacher totals

2. **Assignment History Tracking**
   - Track ALL past quarter assignments (5 years)
   - Use CODES not names (names can change)
   - Prevent students repeating activities as 1st choice

3. **Student Continuation (Competition Projects)**
   - Lock students to continue same project Q1→Q3 or Q2→Q4
   - Student-level control (not project-level)
   - Auto-assign locked students first
   - Auto-unlock after algorithm runs

4. **Students Management**
   - View all students for current quarter
   - Track who has/hasn't entered choices
   - Search/filter students
   - Bulk lock by project code

5. **Clear Choices Workflow**
   - Clear choices at start of quarter
   - Keep assignedProject/Code (for validation)
   - Require "RESET" confirmation
   - Dynamic buttons from innovation_classes

6. **Student Sync from ManageBac**
   - Update grades, names, emails
   - Add new students
   - Mark inactive/graduated
   - Preserve all Innovation data
   - Dry run preview

---

## 📂 DATA STRUCTURES

### Activities (Firestore: `activities/{code}`)

```javascript
{
  code: "EViE",                    // PRIMARY KEY (unique, never changes)
  project: "EViE",                 // Display name (can change)
  teacher: "Mr Justin",
  location: "EViE Room (3-37a)",
  max: 20,                         // Max students allowed
  
  // Calculated fields (updated after algorithm runs)
  teacherTotal: 14,                // Total students assigned to this teacher
  projectTotal: 14,                // Total students assigned to this project
  
  // Management fields
  archived: false,                 // Don't show in student dropdown
  quarters: ["Q1", "Q3"],          // Which quarters offered (optional)
  
  // Metadata
  createdDate: "2024-01-15",
  lastModified: "2025-01-17",
  archivedDate: null
}
```

### Student (Updated Fields)

```javascript
{
  email: "student@igbis.edu.my",
  firstName: "John",
  lastName: "Smith",
  grade: 8,
  choices: ["EViE", "Solar", "", ""],  // Project NAMES
  
  // Current assignment (from LAST algorithm run)
  assignedProject: "EViE",         // Project NAME
  assignedCode: "EViE",            // ✨ NEW - Project CODE
  assignedTeacher: "Mr Justin",
  assignedLocation: "EViE Room (3-37a)",
  preference: 1,
  
  // ✨ NEW - Student continuation
  locked: true,                    // Student continues current project
  lockedDate: "2025-01-17",        // When was lock applied
  lockedBy: "craig.morgan@igbis.edu.my",  // Who locked them
  
  // ✨ NEW - Historical record
  assignmentHistory: [
    {
      quarter: "Q1",               // "Q1", "Q2", "Q3", "Q4"
      year: 2024,                  // Academic year
      project: "EViE",             // Display name
      code: "EViE",                // CRITICAL - for blocking (never changes)
      teacher: "Mr Justin",
      location: "EViE Room (3-37a)",
      assignedDate: "2024-09-15T10:30:00Z"
    },
    {
      quarter: "Q3",
      year: 2025,
      project: "Solar-Powered Model Car",
      code: "Solar",
      teacher: "Mr Kennedy",
      location: "7-25",
      assignedDate: "2025-01-20T10:30:00Z"
    }
  ],
  
  // Sync metadata
  lastSyncedFromManageBac: "2025-01-17T10:00:00Z",
  inactive: false,                 // Not in ManageBac but not graduated
  archived: false                  // Graduated or left school
}
```

---

## 🔧 IMPLEMENTATION PHASES

### Phase 3A: Activities Management ⭐ START HERE

**Purpose:** Foundation - all other features depend on this

#### Backend: ActivitiesService.gs

```javascript
/**
 * Get all activities (cached)
 */
function getAllActivities() {
  return getCachedActivities();
}

/**
 * Get activity by code
 */
function getActivityByCode(code) {
  const activities = getCachedActivities();
  return activities.find(a => a.code === code) || null;
}

/**
 * Get activity by project name
 */
function getActivityByName(projectName) {
  const activities = getCachedActivities();
  return activities.find(a => a.project === projectName) || null;
}

/**
 * Add or update activity
 */
function saveActivity(activity) {
  // Validate required fields
  if (!activity.project) throw new Error('Project name required');
  if (!activity.teacher) throw new Error('Teacher required');
  if (!activity.max) throw new Error('Max students required');
  
  // Auto-generate code if not provided
  if (!activity.code) {
    activity.code = generateActivityCode(activity.project);
  }
  
  // Validate code uniqueness
  const existing = getActivityByCode(activity.code);
  if (existing && existing.project !== activity.project) {
    throw new Error(`Code "${activity.code}" already in use`);
  }
  
  // Set metadata
  const now = new Date().toISOString();
  if (!activity.createdDate) {
    activity.createdDate = now;
  }
  activity.lastModified = now;
  
  // Save to Firestore
  setActivity(activity.code, activity);
  
  // Update cache
  updateCachedActivities();
  
  return activity;
}

/**
 * Archive activity (soft delete)
 */
function archiveActivity(code) {
  const activity = getActivityByCode(code);
  if (!activity) throw new Error('Activity not found');
  
  activity.archived = true;
  activity.archivedDate = new Date().toISOString();
  
  setActivity(code, activity);
  updateCachedActivities();
  
  return activity;
}

/**
 * Restore archived activity
 */
function restoreActivity(code) {
  const activity = getActivityByCode(code);
  if (!activity) throw new Error('Activity not found');
  
  activity.archived = false;
  activity.archivedDate = null;
  
  setActivity(code, activity);
  updateCachedActivities();
  
  return activity;
}

/**
 * Generate unique activity code from project name
 */
function generateActivityCode(projectName) {
  // Remove special chars, take first 5 chars
  let base = projectName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 5);
  let code = base;
  let counter = 1;
  
  // Check uniqueness
  while (getActivityByCode(code)) {
    code = base + counter;
    counter++;
  }
  
  return code;
}

/**
 * Update activity totals after assignment algorithm
 */
function updateActivityTotals() {
  const students = getCachedStudents();
  const activities = getCachedActivities();
  
  // Reset all totals
  activities.forEach(a => {
    a.teacherTotal = 0;
    a.projectTotal = 0;
  });
  
  // Count assigned students
  const teacherCounts = {};
  const projectCounts = {};
  
  students.forEach(s => {
    if (s.assignedCode) {
      projectCounts[s.assignedCode] = (projectCounts[s.assignedCode] || 0) + 1;
    }
    if (s.assignedTeacher) {
      teacherCounts[s.assignedTeacher] = (teacherCounts[s.assignedTeacher] || 0) + 1;
    }
  });
  
  // Update activities
  activities.forEach(a => {
    a.projectTotal = projectCounts[a.code] || 0;
    a.teacherTotal = teacherCounts[a.teacher] || 0;
    setActivity(a.code, a);
  });
  
  updateCachedActivities();
}
```

#### Backend: ActivitiesCacheService.gs

```javascript
const ACTIVITIES_CACHE_KEY = 'ACTIVITIES_CACHE';
const ACTIVITIES_CACHE_TIMESTAMP_KEY = 'ACTIVITIES_CACHE_TIMESTAMP';

function getCachedActivities() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty(ACTIVITIES_CACHE_KEY);
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Error parsing activities cache: ' + e.message);
    }
  }
  
  return updateCachedActivities();
}

function updateCachedActivities() {
  const activities = getAllActivitiesFromFirestore();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperty(ACTIVITIES_CACHE_KEY, JSON.stringify(activities));
  props.setProperty(ACTIVITIES_CACHE_TIMESTAMP_KEY, new Date().getTime().toString());
  
  Logger.log(`✓ Updated activities cache: ${activities.length} activities`);
  return activities;
}

function clearActivitiesCache() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(ACTIVITIES_CACHE_KEY);
  props.deleteProperty(ACTIVITIES_CACHE_TIMESTAMP_KEY);
}

function getAllActivitiesFromFirestore() {
  const firestore = getFirestore();
  const docs = firestore.getDocuments('activities');
  return docs.map(doc => doc.obj);
}

function setActivity(code, data) {
  const firestore = getFirestore();
  firestore.updateDocument(`activities/${code}`, data, true);
}
```

#### UI: Activities Tab (Index.html)

```html
<!-- Activities Management (Super only) -->
<section class="card" id="activities-card" hidden>
  <div class="title">Activities (Projects)</div>
  
  <div style="display:flex; gap:8px; margin-bottom:16px; align-items:center;">
    <input id="activities-search" type="search" placeholder="Search activities..." 
           style="flex:1; padding:8px; border:1px solid rgba(0,0,0,0.2); border-radius:4px;">
    <label style="display:flex; align-items:center; gap:4px;">
      <input type="checkbox" id="show-archived-activities">
      Show Archived
    </label>
    <md-filled-button id="add-activity-btn">
      <svg slot="icon" viewBox="0 0 24 24" style="width:18px;height:18px;fill:currentColor">
        <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
      </svg>
      Add Activity
    </md-filled-button>
  </div>
  
  <div style="overflow-x:auto;">
    <table id="activities-table" class="att-table">
      <!-- Populated by JavaScript -->
    </table>
  </div>
</section>

<!-- Add/Edit Activity Dialog -->
<dialog id="activity-dialog">
  <div style="padding:24px; min-width:400px;">
    <h2 id="activity-dialog-title">Add Activity</h2>
    
    <div style="display:grid; gap:12px; margin:16px 0;">
      <label>
        Project Name *
        <input type="text" id="activity-project" required 
               style="width:100%; padding:8px; margin-top:4px;">
      </label>
      
      <label>
        Teacher *
        <input type="text" id="activity-teacher" required 
               style="width:100%; padding:8px; margin-top:4px;">
      </label>
      
      <label>
        Location *
        <input type="text" id="activity-location" required 
               style="width:100%; padding:8px; margin-top:4px;">
      </label>
      
      <label>
        Code <small>(auto-generated if blank)</small>
        <input type="text" id="activity-code" 
               style="width:100%; padding:8px; margin-top:4px;">
      </label>
      
      <label>
        Max Students *
        <input type="number" id="activity-max" min="1" required 
               style="width:100%; padding:8px; margin-top:4px;" value="20">
      </label>
      
      <label>
        Quarters Offered
        <div style="display:flex; gap:16px; margin-top:8px;">
          <label><input type="checkbox" value="Q1" class="activity-quarter"> Q1</label>
          <label><input type="checkbox" value="Q2" class="activity-quarter"> Q2</label>
          <label><input type="checkbox" value="Q3" class="activity-quarter"> Q3</label>
          <label><input type="checkbox" value="Q4" class="activity-quarter"> Q4</label>
        </div>
      </label>
    </div>
    
    <div style="display:flex; gap:8px; justify-content:flex-end;">
      <md-text-button id="activity-cancel-btn">Cancel</md-text-button>
      <md-filled-button id="activity-save-btn">Save</md-filled-button>
    </div>
  </div>
</dialog>
```

#### Checklist: Phase 3A
- [ ] Create ActivitiesService.gs
- [ ] Create ActivitiesCacheService.gs  
- [ ] Create FirestoreService functions (setActivity, etc.)
- [ ] Migrate existing activities from CSV
- [ ] Add Activities tab to Index.html
- [ ] Wire up Add/Edit/Archive buttons
- [ ] Implement search/filter
- [ ] Test code auto-generation
- [ ] Test archive/restore
- [ ] Update bootstrap to include activities

---

### Phase 3B: Students Management Tab

**Purpose:** View students, track choices, lock for continuation

#### Backend: Code.gs

```javascript
/**
 * Get students for management (Super/Admin)
 */
function getStudentsForManagement() {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember) throw new Error('Not authorized');
  
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  
  const students = getCachedStudentsByGrades(gradesForQuarter);
  
  return students.map(s => ({
    email: s.email,
    firstName: s.firstName || '',
    lastName: s.lastName || '',
    grade: s.grade || '',
    hasChoices: (s.choices || []).some(c => c),
    choices: s.choices || ['', '', '', ''],
    currentProject: s.assignedProject || '',
    currentCode: s.assignedCode || '',
    locked: s.locked || false,
    lockedDate: s.lockedDate || null,
    lockedBy: s.lockedBy || null
  }));
}

/**
 * Lock student to continue current project
 */
function lockStudent(email, locked = true) {
  const staffEmail = _getEmailOrThrow();
  const staffMember = getStaffMember(staffEmail);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Only Super users can lock students');
  }
  
  const student = getStudent(email);
  if (!student) throw new Error('Student not found');
  
  const updates = {
    locked: locked,
    lockedDate: locked ? new Date().toISOString() : null,
    lockedBy: locked ? staffEmail : null
  };
  
  updateStudent(email, updates);
  updateCachedStudents();
  
  return { ok: true };
}

/**
 * Bulk lock students by project code
 */
function lockAllByProject(projectCode) {
  const staffEmail = _getEmailOrThrow();
  const staffMember = getStaffMember(staffEmail);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Only Super users can lock students');
  }
  
  const students = getCachedStudents();
  const toLock = students.filter(s => s.assignedCode === projectCode);
  
  let count = 0;
  toLock.forEach(s => {
    updateStudent(s.email, {
      locked: true,
      lockedDate: new Date().toISOString(),
      lockedBy: staffEmail
    });
    count++;
  });
  
  updateCachedStudents();
  
  Logger.log(`Locked ${count} students in project ${projectCode}`);
  return { ok: true, count: count };
}

/**
 * Get students with missing choices
 */
function getStudentsWithMissingChoices() {
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  
  const students = getCachedStudentsByGrades(gradesForQuarter);
  const missing = students.filter(s => !(s.choices || []).some(c => c));
  
  return missing.map(s => ({
    email: s.email,
    name: `${s.firstName} ${s.lastName}`,
    grade: s.grade
  }));
}
```

#### UI: Students Tab

```html
<section class="card" id="students-card" hidden>
  <div class="title">Students Management</div>
  
  <div style="display:flex; gap:8px; margin-bottom:16px; align-items:center;">
    <input id="students-search" type="search" placeholder="Search students..." 
           style="flex:1; padding:8px; border:1px solid rgba(0,0,0,0.2); border-radius:4px;">
    <label style="display:flex; align-items:center; gap:4px;">
      <input type="checkbox" id="show-missing-choices">
      Show only missing choices
    </label>
  </div>
  
  <div id="students-stats" style="margin-bottom:12px; font-size:0.9rem; color:#666;">
    <!-- Populated: "Showing 95 students | 82 entered | 13 missing" -->
  </div>
  
  <div style="overflow-x:auto;">
    <table id="students-table" class="att-table">
      <thead>
        <tr>
          <th><input type="checkbox" id="select-all-students"></th>
          <th>Name</th>
          <th>Grade</th>
          <th>Choices</th>
          <th>Current Project</th>
          <th>Lock</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <!-- Populated by JavaScript -->
      </tbody>
    </table>
  </div>
  
  <div style="margin-top:16px; display:flex; gap:8px;">
    <md-outlined-button id="lock-selected-btn">Lock Selected</md-outlined-button>
    <md-outlined-button id="unlock-selected-btn">Unlock Selected</md-outlined-button>
    <md-outlined-button id="email-missing-btn">Email Missing Choices</md-outlined-button>
  </div>
</section>
```

#### Checklist: Phase 3B
- [ ] Create getStudentsForManagement()
- [ ] Create lockStudent()
- [ ] Create lockAllByProject()
- [ ] Create getStudentsWithMissingChoices()
- [ ] Add Students tab to Index.html
- [ ] Students table with all columns
- [ ] Search filter
- [ ] "Show only missing" filter
- [ ] Lock checkbox per student
- [ ] Bulk lock/unlock buttons
- [ ] Email missing choices feature

---

### Phase 3C: Assignment History Tracking

**Purpose:** Record all past assignments, prevent repeats

#### Backend Updates

```javascript
/**
 * Get blocked activity codes for student
 * Returns codes from history + current assignment
 */
function getBlockedActivityCodes(email) {
  const student = getStudent(email);
  if (!student) return [];
  
  const blocked = [];
  
  // Add current assignedCode (from previous quarter)
  if (student.assignedCode) {
    blocked.push(student.assignedCode);
  }
  
  // Add all codes from history
  if (student.assignmentHistory) {
    student.assignmentHistory.forEach(h => {
      if (h.code && !blocked.includes(h.code)) {
        blocked.push(h.code);
      }
    });
  }
  
  return blocked;
}

/**
 * Save current assignment to history
 * Call BEFORE algorithm overwrites assignedCode
 */
function saveAssignmentToHistory(student) {
  if (!student.assignedCode || !student.assignedProject) {
    return; // No current assignment to save
  }
  
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const currentYear = new Date().getFullYear();
  
  const historyEntry = {
    quarter: `Q${currentQuarter}`,
    year: currentYear,
    project: student.assignedProject,
    code: student.assignedCode,           // CRITICAL for blocking
    teacher: student.assignedTeacher || '',
    location: student.assignedLocation || '',
    assignedDate: new Date().toISOString()
  };
  
  if (!student.assignmentHistory) {
    student.assignmentHistory = [];
  }
  
  // Don't duplicate
  const exists = student.assignmentHistory.some(h => 
    h.quarter === historyEntry.quarter && 
    h.year === historyEntry.year &&
    h.code === historyEntry.code
  );
  
  if (!exists) {
    student.assignmentHistory.push(historyEntry);
    updateStudent(student.email, { 
      assignmentHistory: student.assignmentHistory 
    });
  }
}

/**
 * Updated assignment algorithm
 * STEP 1: Handle locked students
 * STEP 2: Save to history
 * STEP 3: Run fair assignment
 */
function assignProjectsFair() {
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
  
  Logger.log('=== ASSIGNMENT ALGORITHM ===');
  Logger.log(`Quarter: Q${currentQuarter}`);
  Logger.log(`Grades: ${gradesForQuarter.join(', ')}\n`);
  
  const students = getCachedStudentsByGrades(gradesForQuarter);
  
  // STEP 1: Handle locked students FIRST
  Logger.log('Step 1: Handling locked students...');
  const lockedStudents = students.filter(s => s.locked);
  Logger.log(`Found ${lockedStudents.length} locked students\n`);
  
  lockedStudents.forEach(student => {
    // Keep them in their current project
    const activity = getActivityByCode(student.assignedCode);
    
    if (activity) {
      Logger.log(`🔒 ${student.firstName} ${student.lastName} → ${activity.project} (locked)`);
      
      // Assignment stays the same, just unlock
      updateStudent(student.email, {
        locked: false,
        lockedDate: null,
        lockedBy: null
      });
    } else {
      Logger.log(`⚠️  ${student.firstName} ${student.lastName} - locked but activity not found`);
    }
  });
  
  // STEP 2: Save ALL students' current assignments to history
  Logger.log('\nStep 2: Saving assignments to history...');
  let historySaved = 0;
  students.forEach(student => {
    if (student.assignedCode && student.assignedProject) {
      saveAssignmentToHistory(student);
      historySaved++;
    }
  });
  Logger.log(`Saved ${historySaved} assignments to history\n`);
  
  // STEP 3: Run fair assignment for UNLOCKED students
  Logger.log('Step 3: Running fair assignment algorithm...');
  const unlockedStudents = students.filter(s => !s.locked);
  Logger.log(`Assigning ${unlockedStudents.length} unlocked students\n`);
  
  // ... EXISTING FAIR ASSIGNMENT ALGORITHM CODE ...
  // (This is where the complex algorithm logic goes)
  
  // STEP 4: Update assignedCode after assignment
  Logger.log('Step 4: Updating assigned codes...');
  students.forEach(student => {
    if (student.assignedProject) {
      const activity = getActivityByName(student.assignedProject);
      if (activity) {
        student.assignedCode = activity.code;
        updateStudent(student.email, {
          assignedCode: student.assignedCode
        });
      }
    }
  });
  
  // STEP 5: Update activity totals
  Logger.log('\nStep 5: Updating activity totals...');
  updateActivityTotals();
  
  // STEP 6: Update cache
  updateCachedStudents();
  
  Logger.log('\n=== ASSIGNMENT COMPLETE ===');
}
```

#### Student Bootstrap Updates

```javascript
function _getStudentBootstrap(email) {
  const config = getConfig();
  const editingOpen = config.acceptingChoices || false;
  const instructions = config.instructions || '';
  const currentQuarter = config.currentQuarter || 1;
  
  // Get all activities for current quarter
  const allActivities = getCachedActivities();
  const activities = allActivities
    .filter(a => !a.archived)  // Don't show archived
    .filter(a => !a.quarters || a.quarters.includes(`Q${currentQuarter}`))
    .map(a => ({
      code: a.code,           // Store code
      project: a.project,     // Display name
      teacher: a.teacher,
      location: a.location
    }));
  
  const allStudents = getCachedStudents();
  let student = allStudents.find(s => s.email === email);
  let missingStudent = false;
  let choices = ['', '', '', ''];
  let locked = false;
  let blockedCodes = [];
  
  if (!student) {
    missingStudent = true;
    student = {
      firstName: '',
      lastName: '',
      email: email,
      grade: ''
    };
  } else {
    choices = student.choices || ['', '', '', ''];
    while (choices.length < 4) choices.push('');
    locked = student.locked || false;
    blockedCodes = getBlockedActivityCodes(email);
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
      grade: student.grade || ''
    },
    choices,
    locked,                              // NEW
    lockedProject: student.assignedProject || '',  // NEW
    lockedCode: student.assignedCode || '',        // NEW
    blockedCodes,                        // NEW - for filtering
    missingStudent
  };
}
```

#### UI: Enter Choices Updates

```javascript
function renderStudentChoices() {
  const isLocked = BOOTSTRAP.locked;
  const blockedCodes = BOOTSTRAP.blockedCodes || [];
  
  // Show lock banner if student is locked
  if (isLocked) {
    const banner = document.createElement('div');
    banner.style.cssText = 'background:#fff3cd; padding:12px; border-radius:8px; margin-bottom:16px;';
    banner.innerHTML = `
      🔒 You are continuing with <strong>${BOOTSTRAP.lockedProject}</strong>
      <br><small>Your first choice has been set. You can still select backup choices.</small>
    `;
    document.getElementById('choices-card').prepend(banner);
  }
  
  // Build first choice dropdown
  const choice0 = document.getElementById('choice-0');
  choice0.innerHTML = '<option value="">— None —</option>';
  
  if (isLocked) {
    // Locked: Pre-fill and disable
    const opt = document.createElement('option');
    opt.value = BOOTSTRAP.lockedCode;
    opt.textContent = BOOTSTRAP.lockedProject;
    opt.selected = true;
    choice0.appendChild(opt);
    choice0.disabled = true;
    choice0.style.background = '#f0f0f0';
  } else {
    // Unlocked: Filter blocked activities
    BOOTSTRAP.activities.forEach(activity => {
      const opt = document.createElement('option');
      opt.value = activity.code;
      opt.textContent = activity.project;
      
      // Disable if student already did this
      if (blockedCodes.includes(activity.code)) {
        opt.disabled = true;
        opt.textContent += ' ✓ (Already completed)';
        opt.style.color = '#999';
      }
      
      choice0.appendChild(opt);
    });
  }
  
  // Choices 2-4: Show all activities (no filtering)
  for (let i = 1; i < 4; i++) {
    const select = document.getElementById(`choice-${i}`);
    select.innerHTML = '<option value="">— None —</option>';
    
    BOOTSTRAP.activities.forEach(activity => {
      const opt = document.createElement('option');
      opt.value = activity.code;
      opt.textContent = activity.project;
      select.appendChild(opt);
    });
    
    // Set saved value
    select.value = SELECTIONS[i] || '';
  }
}
```

#### Checklist: Phase 3C
- [ ] Add `assignedCode` field to students
- [ ] Add `assignmentHistory` field to students
- [ ] Create getBlockedActivityCodes()
- [ ] Create saveAssignmentToHistory()
- [ ] Update assignProjectsFair() algorithm
- [ ] Update _getStudentBootstrap()
- [ ] Update Enter Choices UI
- [ ] Add lock banner
- [ ] Filter first choice by blocked codes
- [ ] Test history recording
- [ ] Test blocking logic

---

### Phase 3D: Clear Choices Function

**Purpose:** Clear choices at start of quarter with confirmation

#### Backend: Code.gs

```javascript
/**
 * Clear choices for specific grade group
 * Requires "RESET" confirmation
 */
function clearChoicesForGrades(grades, confirmText) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Only Super users can clear choices');
  }
  
  if (confirmText !== 'RESET') {
    throw new Error('You must type RESET to confirm');
  }
  
  const students = getCachedStudentsByGrades(grades);
  
  let count = 0;
  students.forEach(student => {
    // Clear choices only - KEEP assignments for validation
    updateStudent(student.email, {
      choices: ['', '', '', '']
      // assignedProject, assignedCode, etc. STAY
    });
    count++;
  });
  
  updateCachedStudents();
  
  Logger.log(`Cleared choices for ${count} students in grades ${grades.join(',')}`);
  
  return { 
    ok: true, 
    count: count,
    grades: grades 
  };
}
```

#### UI: Admin Settings

```html
<div style="margin-top:16px;">
  <div class="title" style="font-size:1rem;">Clear Student Choices</div>
  <div class="muted" style="margin-bottom:8px;">
    ⚠️ This will clear all choices for the selected group.
    Current assignments will be preserved for validation.
  </div>
  
  <div id="clear-choices-buttons">
    <!-- Populated dynamically from innovation_classes -->
  </div>
</div>
```

```javascript
function renderClearChoicesButtons() {
  const container = document.getElementById('clear-choices-buttons');
  const classes = getCachedClasses();
  
  container.innerHTML = '';
  
  classes.forEach(cls => {
    const btn = document.createElement('md-outlined-button');
    btn.textContent = `Clear ${cls.name} (Grades ${cls.grades.join(',')})`;
    btn.style.marginRight = '8px';
    btn.style.marginBottom = '8px';
    
    btn.addEventListener('click', () => {
      const confirmed = prompt(
        `⚠️ WARNING: Clear all choices for:\n\n` +
        `Class: ${cls.name}\n` +
        `Grades: ${cls.grades.join(', ')}\n` +
        `Quarters: ${cls.quarters.join(', ')}\n\n` +
        `Current assignments will be preserved.\n` +
        `Students will need to re-enter choices.\n\n` +
        `Type RESET to confirm:`
      );
      
      if (confirmed === 'RESET') {
        showLoading('Clearing choices...');
        google.script.run
          .withSuccessHandler(result => {
            hideLoading();
            alert(`✓ Cleared choices for ${result.count} students in grades ${result.grades.join(', ')}`);
          })
          .withFailureHandler(err => {
            hideLoading();
            alert('Error: ' + (err.message || err));
          })
          .clearChoicesForGrades(cls.grades, confirmed);
      } else if (confirmed !== null) {
        alert('Confirmation failed. You must type RESET exactly.');
      }
    });
    
    container.appendChild(btn);
  });
}
```

#### Checklist: Phase 3D
- [ ] Create clearChoicesForGrades()
- [ ] Add clear buttons to Admin tab
- [ ] Load buttons from innovation_classes
- [ ] Implement "RESET" confirmation
- [ ] Test clearing preserves assignments
- [ ] Test for each class group

---

### Phase 3E: Student Sync from ManageBac

**Purpose:** Update student data, add new students, mark graduated

#### Backend: Code.gs

```javascript
/**
 * Sync students from ManageBac
 * @param {boolean} dryRun - Preview changes only
 */
function syncStudentsFromManageBac(dryRun = false) {
  Logger.log('=== SYNCING STUDENTS FROM MANAGEBAC ===');
  Logger.log(`Dry run: ${dryRun ? 'YES' : 'NO'}\n`);
  
  const startTime = new Date();
  
  // 1. Fetch from ManageBac
  const managebacStudents = fetchMYPStudentsFromManageBac();
  Logger.log(`✓ Fetched ${managebacStudents.length} from ManageBac\n`);
  
  // 2. Load from Firestore
  const firestoreStudents = getAllStudentsFromFirestore();
  Logger.log(`✓ Loaded ${firestoreStudents.length} from Firestore\n`);
  
  // 3. Create maps
  const mbMap = new Map();
  const fsMap = new Map();
  
  managebacStudents.forEach(s => {
    if (s.email) mbMap.set(s.email.toLowerCase(), s);
  });
  
  firestoreStudents.forEach(s => {
    if (s.email) fsMap.set(s.email.toLowerCase(), s);
  });
  
  // 4. Process
  const results = {
    updated: [],
    added: [],
    inactive: [],
    graduated: [],
    unchanged: [],
    errors: []
  };
  
  // 4a. UPDATE or ADD
  managebacStudents.forEach(mbStudent => {
    const email = mbStudent.email.toLowerCase();
    const fsStudent = fsMap.get(email);
    
    try {
      if (fsStudent) {
        // Check if update needed
        const needsUpdate = 
          fsStudent.grade !== mbStudent.grade ||
          fsStudent.firstName !== mbStudent.firstName ||
          fsStudent.lastName !== mbStudent.lastName;
        
        if (needsUpdate) {
          if (!dryRun) {
            mergeStudentData(email, mbStudent, fsStudent);
          }
          results.updated.push({
            email,
            oldGrade: fsStudent.grade,
            newGrade: mbStudent.grade
          });
        } else {
          results.unchanged.push(email);
        }
      } else {
        // New student
        if (!dryRun) {
          addNewStudent(mbStudent);
        }
        results.added.push({
          email,
          name: `${mbStudent.firstName} ${mbStudent.lastName}`,
          grade: mbStudent.grade
        });
      }
    } catch (e) {
      results.errors.push({ email, error: e.message });
    }
  });
  
  // 4b. CHECK missing
  firestoreStudents.forEach(fsStudent => {
    const email = fsStudent.email.toLowerCase();
    
    if (mbMap.has(email)) return;
    if (fsStudent.archived || fsStudent.inactive) return;
    
    try {
      const grade = fsStudent.grade || 0;
      
      if (grade >= 11) {
        // Graduated
        if (!dryRun) {
          archiveStudent(email, 'Graduated (Grade 11+)');
        }
        results.graduated.push({ email, grade });
      } else if (grade >= 6 && grade <= 10) {
        // Mark inactive
        if (!dryRun) {
          markStudentInactive(email, 'Not in ManageBac');
        }
        results.inactive.push({ email, grade });
      }
    } catch (e) {
      results.errors.push({ email, error: e.message });
    }
  });
  
  // 5. Update cache
  if (!dryRun) {
    updateCachedStudents();
  }
  
  // 6. Report
  const duration = ((new Date() - startTime) / 1000).toFixed(1);
  Logger.log(`\nDuration: ${duration}s`);
  Logger.log(`Added: ${results.added.length}`);
  Logger.log(`Updated: ${results.updated.length}`);
  Logger.log(`Inactive: ${results.inactive.length}`);
  Logger.log(`Graduated: ${results.graduated.length}`);
  
  return results;
}

function mergeStudentData(email, mbData, fsData) {
  const merged = {
    // FROM MANAGEBAC
    managebacId: mbData.managebacId,
    firstName: mbData.firstName,
    lastName: mbData.lastName,
    email: mbData.email,
    grade: mbData.grade,
    
    // FROM FIRESTORE (preserve)
    choices: fsData.choices || ['', '', '', ''],
    assignedProject: fsData.assignedProject || '',
    assignedCode: fsData.assignedCode || '',
    assignedTeacher: fsData.assignedTeacher || '',
    assignedLocation: fsData.assignedLocation || '',
    preference: fsData.preference,
    locked: fsData.locked || false,
    assignmentHistory: fsData.assignmentHistory || [],
    
    // Update metadata
    lastSyncedFromManageBac: new Date().toISOString(),
    inactive: false
  };
  
  updateStudent(email, merged);
}

function addNewStudent(mbData) {
  const student = {
    // FROM MANAGEBAC
    managebacId: mbData.managebacId,
    firstName: mbData.firstName,
    lastName: mbData.lastName,
    email: mbData.email,
    grade: mbData.grade,
    
    // INITIALIZE
    choices: ['', '', '', ''],
    assignedProject: '',
    assignedCode: '',
    assignedTeacher: '',
    assignedLocation: '',
    preference: null,
    locked: false,
    assignmentHistory: [],
    
    addedFromManageBac: new Date().toISOString()
  };
  
  setStudent(mbData.email, student);
}

function markStudentInactive(email, reason) {
  updateStudent(email, {
    inactive: true,
    inactiveDate: new Date().toISOString(),
    inactiveReason: reason
  });
}

function archiveStudent(email, reason) {
  updateStudent(email, {
    archived: true,
    archivedDate: new Date().toISOString(),
    archivedReason: reason
  });
}
```

#### UI: Admin Settings

```html
<div style="margin-top:16px;">
  <div class="title" style="font-size:1rem;">Sync Students from ManageBac</div>
  <div class="muted" style="margin-bottom:8px;">
    Updates grades and names. Preserves all Innovation data.
  </div>
  
  <md-filled-button id="sync-students-btn">
    <svg slot="icon">...</svg>
    Sync from ManageBac
  </md-filled-button>
  
  <md-outlined-button id="sync-preview-btn" style="margin-left:8px;">
    Preview Changes
  </md-outlined-button>
  
  <div id="sync-results" style="margin-top:12px; display:none;"></div>
</div>
```

#### Checklist: Phase 3E
- [ ] Create syncStudentsFromManageBac()
- [ ] Create helper functions (merge, add, archive)
- [ ] Add sync buttons to Admin tab
- [ ] Implement preview (dry run)
- [ ] Display sync results
- [ ] Test grade updates
- [ ] Test new student addition
- [ ] Test inactive marking
- [ ] Verify data preservation

---

## 🧪 TESTING PLAN

### Test Sequence

1. **Activities Management**
   - Add 3 new activities
   - Edit activity names
   - Archive activity
   - Restore activity
   - Verify codes are unique
   - Test search/filter

2. **Students Management**
   - View all students
   - Filter missing choices
   - Lock 5 students
   - Bulk lock all EViE students
   - Test search

3. **Enter Choices (Student View)**
   - Login as unlocked student
   - Verify past projects blocked in first choice
   - Enter 4 choices
   - Login as locked student
   - Verify first choice pre-filled and disabled

4. **Assignment Algorithm**
   - Clear choices for test group
   - Students enter choices
   - Run algorithm
   - Verify locked students stay in project
   - Verify unlocked assigned fairly
   - Verify history recorded
   - Verify activity totals updated

5. **Student Sync**
   - Run preview
   - Verify changes shown
   - Run actual sync
   - Verify grades updated
   - Verify new students added
   - Verify data preserved

---

## 📋 FINAL TODO: Algorithm Review

### ⚠️ IMPORTANT - After Phase 3 Complete

**Task:** Review `assignProjectsFair()` function to ensure fair assignment

**Questions to verify:**
1. Does it properly balance students across activities?
2. Does it respect max capacity per activity?
3. Does it consider student preferences (1st, 2nd, 3rd, 4th choice)?
4. Does it handle edge cases (over-subscribed activities)?
5. Is the distribution truly "fair"?

**Action items:**
- [ ] Review current algorithm code
- [ ] Test with real data
- [ ] Verify fairness metrics
- [ ] Optimize if needed
- [ ] Document algorithm logic
- [ ] Add logging for transparency

---

## 🎯 SUCCESS CRITERIA

### Phase 3 Complete When:
- [ ] All activities managed in database
- [ ] Students can be locked for continuation
- [ ] Assignment history prevents repeats
- [ ] Clear choices works with confirmation
- [ ] Student sync updates data safely
- [ ] Algorithm respects all rules
- [ ] All caches updated correctly
- [ ] UI shows correct filtered data
- [ ] Full workflow tested end-to-end

### Algorithm Review Complete When:
- [ ] Fair distribution verified
- [ ] Edge cases handled
- [ ] Performance acceptable
- [ ] Logged transparently
- [ ] Documented thoroughly

---

**Document Version:** 1.0  
**Last Updated:** 2025-01-18  
**Status:** Ready for Implementation
