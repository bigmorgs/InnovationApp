# 📊 Current Implementation Analysis & Requirements

## ✅ CURRENT IMPLEMENTATION - HOW ASSIGNMENTS ARE DISPLAYED

### 1. Student Choices Tab (Admin/Super View)
**Location:** "Student Choices" button → `publish-card`
**Function:** `getAssignmentsPublish(mode)`
**Data Source:** `getCachedStudentsByGrades(gradesForQuarter)` ✅ CORRECT

**Displays:**
```
First Name | Last Name | E-mail | Grade | Assigned Project | Teacher | Location | Code | Preference
```

**Current Logic:**
- ✅ Filters by current quarter (Q1/Q3 = grades 8,9 | Q2/Q4 = grades 6,7,10)
- ✅ Uses cached students (fast)
- ✅ Shows assignedProject, assignedTeacher, assignedLocation, assignedCode, preference

**Data Fields Used:**
```javascript
{
  assignedProject: "Activity Name",
  assignedTeacher: "Teacher Name", 
  assignedLocation: "Room 123",
  assignedCode: "ABC",
  preference: 1  // Which choice was assigned (1-4)
}
```

### 2. Attendance Tab
**Location:** "Attendance" button → `att-card`
**Function:** `getAttendanceAll()`
**Data Source:** `getCachedStudentsByGrades(gradesForQuarter)` ✅ CORRECT

**Displays:**
```
Student Name | Project | Attendance (Present/Absent radios)
```

**Current Logic:**
- ✅ Filters by TODAY's date record (gets grades from date)
- ✅ Uses cached students (fast)
- ✅ Shows assignedProject as "Project" column
- ✅ Groups by assignedTeacher

**Data Fields Used:**
```javascript
{
  firstName: "John",
  lastName: "Doe",
  assignedProject: "Activity Name",  // Shown in "Project" column
  assignedTeacher: "Teacher Name",   // Used for grouping
  assignedLocation: "Room 123"       // Shown in title
}
```

---

## 🎯 REQUIREMENT SUMMARY

### Business Rules
1. **Quarter Groupings (from config/innovation_classes - NOT hardcoded):**
   - Class A: Grades [8,9], Quarters ["Q1","Q3"]
   - Class B: Grades [6,7,10], Quarters ["Q2","Q4"]

2. **Assignment History:**
   - Track ALL quarters forever (5 years max - MYP duration)
   - Prevent students from choosing SAME project as 1st choice
   - Allow previous projects as choices 2-4

3. **Quarter Workflow:**
   - **Admin:** Clear choices at START of quarter (BIG WARNING, type "RESET")
   - **Students:** Enter new choices
   - **Admin:** Run assignment algorithm
   - **System:** Record to assignment history

4. **Data Retention:**
   - ✅ DELETE absences (daily only, not historical)
   - ✅ KEEP assignment history (forever)

---

## 🗂️ REQUIRED DATA STRUCTURE CHANGES

### Student Object (Firestore: `students/{email}`)

**CURRENT:**
```javascript
{
  email: "student@igbis.edu.my",
  firstName: "John",
  lastName: "Doe",
  grade: 8,
  choices: ["Activity A", "Activity B", "", ""],
  
  // Current quarter assignment
  assignedProject: "Activity A",
  assignedTeacher: "Teacher Name",
  assignedLocation: "Room 123",
  assignedCode: "ABC",
  preference: 1
}
```

**NEW (add assignmentHistory):**
```javascript
{
  email: "student@igbis.edu.my",
  firstName: "John",
  lastName: "Doe",
  grade: 8,
  choices: ["Activity A", "Activity B", "", ""],  // Current quarter choices
  
  // Current quarter assignment (CURRENT - keeps same)
  assignedProject: "Activity A",
  assignedTeacher: "Teacher Name",
  assignedLocation: "Room 123",
  assignedCode: "ABC",
  preference: 1,
  
  // NEW - Historical record
  assignmentHistory: [
    {
      quarter: "Q1",           // "Q1", "Q2", "Q3", "Q4"
      year: 2024,              // Academic year
      project: "Activity X",
      teacher: "Teacher Y",
      location: "Room 101",
      assignedDate: "2024-09-15T10:30:00Z"
    },
    {
      quarter: "Q3",
      year: 2025,
      project: "Activity A",
      teacher: "Teacher Name",
      location: "Room 123",
      assignedDate: "2025-01-20T10:30:00Z"
    }
  ]
}
```

---

## 🔧 REQUIRED IMPLEMENTATIONS

### Phase 1: Assignment History Tracking

#### 1.1 Update Assignment Algorithm
**File:** `Code.gs` → `assignProjectsFair()`
**After** algorithm assigns projects, add to history:

```javascript
function recordAssignmentToHistory(student, currentQuarter, currentYear) {
  if (!student.assignedProject) return;
  
  const historyEntry = {
    quarter: `Q${currentQuarter}`,
    year: currentYear,
    project: student.assignedProject,
    teacher: student.assignedTeacher || '',
    location: student.assignedLocation || '',
    assignedDate: new Date().toISOString()
  };
  
  if (!student.assignmentHistory) {
    student.assignmentHistory = [];
  }
  
  student.assignmentHistory.push(historyEntry);
  
  // Save to Firestore
  updateStudent(student.email, { assignmentHistory: student.assignmentHistory });
}
```

#### 1.2 Migration Script
Create one-time migration to convert existing `assignedProject` to history:

```javascript
function migrateExistingAssignmentsToHistory() {
  const config = getConfig();
  const currentQuarter = config.currentQuarter || 1;
  const currentYear = new Date().getFullYear();
  
  const allStudents = getAllStudentsFromFirestore();
  
  allStudents.forEach(student => {
    if (student.assignedProject && !student.assignmentHistory) {
      student.assignmentHistory = [{
        quarter: `Q${currentQuarter}`,
        year: currentYear,
        project: student.assignedProject,
        teacher: student.assignedTeacher || '',
        location: student.assignedLocation || '',
        assignedDate: new Date().toISOString()
      }];
      
      updateStudent(student.email, { assignmentHistory: student.assignmentHistory });
    }
  });
  
  Logger.log(`Migrated ${allStudents.length} students`);
}
```

---

### Phase 2: Clear Choices Function

#### 2.1 Backend Function
**File:** `Code.gs`

```javascript
/**
 * Clear choices and assignments for specific grade group
 * WARNING: This is destructive and should require confirmation
 * @param {Array} grades - e.g. [8, 9] or [6, 7, 10]
 * @param {string} confirmText - Must be exactly "RESET"
 * @returns {Object} Result with count
 */
function clearChoicesForGrades(grades, confirmText) {
  const email = _getEmailOrThrow();
  const staffMember = getStaffMember(email);
  
  if (!staffMember || staffMember.role.toLowerCase() !== 'super') {
    throw new Error('Only Super users can clear choices.');
  }
  
  if (confirmText !== 'RESET') {
    throw new Error('You must type RESET to confirm this action.');
  }
  
  // Get students by grades
  const students = getCachedStudentsByGrades(grades);
  
  let count = 0;
  students.forEach(student => {
    // Clear choices and current assignment
    // But KEEP assignmentHistory
    const updates = {
      choices: ['', '', '', ''],
      assignedProject: '',
      assignedTeacher: '',
      assignedLocation: '',
      assignedCode: '',
      preference: null
    };
    
    updateStudent(student.email, updates);
    count++;
  });
  
  // Refresh cache
  updateCachedStudents();
  
  Logger.log(`Cleared choices for ${count} students in grades ${grades.join(',')}`);
  
  return { 
    ok: true, 
    count: count,
    grades: grades 
  };
}
```

#### 2.2 UI Implementation
**File:** `Index.html` - Admin Settings Card

Add buttons for each class group (NOT hardcoded grades):

```html
<div style="margin-top:16px;">
  <div class="title" style="font-size:1rem;">Clear Student Choices</div>
  <div class="muted" style="margin-bottom:8px;">
    ⚠️ This will clear all choices and assignments for the selected group.
    Assignment history will be preserved.
  </div>
  
  <!-- Dynamic buttons based on innovation_classes -->
  <div id="clear-choices-buttons">
    <!-- Populated dynamically from config/innovation_classes -->
  </div>
</div>
```

JavaScript to populate buttons:

```javascript
function renderClearChoicesButtons() {
  const container = document.getElementById('clear-choices-buttons');
  const classes = getCachedClasses(); // From ClassesCacheService
  
  container.innerHTML = '';
  
  classes.forEach(cls => {
    const btn = document.createElement('md-outlined-button');
    btn.textContent = `Clear ${cls.name} (Grades ${cls.grades.join(',')})`;
    btn.style.marginRight = '8px';
    btn.style.marginBottom = '8px';
    
    btn.addEventListener('click', () => {
      const confirmed = prompt(
        `⚠️ WARNING: This will clear all choices and assignments for:\n\n` +
        `Class: ${cls.name}\n` +
        `Grades: ${cls.grades.join(', ')}\n` +
        `Quarters: ${cls.quarters.join(', ')}\n\n` +
        `Assignment history will be preserved, but current choices will be deleted.\n\n` +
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

---

### Phase 3: First Choice Validation

#### 3.1 Get Student's Past Projects
**File:** `Code.gs`

```javascript
/**
 * Get list of projects student has already done
 * @param {string} email - Student email
 * @returns {Array} Array of project names
 */
function getStudentPastProjects(email) {
  const student = getStudent(email);
  
  if (!student || !student.assignmentHistory) {
    return [];
  }
  
  return student.assignmentHistory.map(h => h.project);
}
```

#### 3.2 Update Student Bootstrap
**File:** `Code.gs` → `_getStudentBootstrap()`

```javascript
// In _getStudentBootstrap, add:
const pastProjects = student.assignmentHistory 
  ? student.assignmentHistory.map(h => h.project) 
  : [];

return {
  role: 'Student',
  instructions,
  editingOpen,
  activities,
  student: { ... },
  choices,
  pastProjects,  // NEW - for filtering first choice
  missingStudent
};
```

#### 3.3 UI - Filter First Choice Dropdown
**File:** `Index.html`

```javascript
function rebuildAllSelects() {
  const pastProjects = PAST_PROJECTS || [];  // Set from bootstrap
  
  for (let i = 0; i < 4; i++) {
    const sel = document.getElementById(`choice-${i}`);
    if (!sel) continue;
    
    sel.innerHTML = '<option value="">— None —</option>';
    
    ACTIVITIES.forEach(act => {
      const opt = document.createElement('option');
      opt.value = act.key;
      opt.textContent = act.label;
      
      // First choice: disable past projects
      if (i === 0 && pastProjects.includes(act.project)) {
        opt.disabled = true;
        opt.textContent += ' (Already completed)';
      }
      
      sel.appendChild(opt);
    });
    
    sel.value = SELECTIONS[i] || '';
  }
}
```

---

## 📋 IMPLEMENTATION CHECKLIST

### ✅ Phase 1: Assignment History
- [ ] Add `assignmentHistory` field to student schema
- [ ] Update assignment algorithm to record history
- [ ] Create migration script for existing data
- [ ] Run migration once
- [ ] Update cache to include history

### ✅ Phase 2: Clear Choices
- [ ] Create `clearChoicesForGrades()` backend function
- [ ] Add clear buttons to Admin tab
- [ ] Implement "RESET" confirmation
- [ ] Load buttons dynamically from innovation_classes
- [ ] Test clearing for each class group

### ✅ Phase 3: First Choice Validation
- [ ] Create `getStudentPastProjects()` function
- [ ] Update `_getStudentBootstrap()` to include pastProjects
- [ ] Update UI to filter first choice dropdown
- [ ] Add visual indicator for completed projects
- [ ] Test validation (client-side)
- [ ] Add server-side validation in save function

### ✅ Phase 4: Testing
- [ ] Test full workflow: Clear → Students choose → Assign → History recorded
- [ ] Verify past projects prevent first choice
- [ ] Verify past projects allowed in choices 2-4
- [ ] Test with both class groups (8,9 and 6,7,10)
- [ ] Verify cache updates correctly

---

## ❓ ANSWERS TO YOUR QUESTION

> "How is this currently implemented? Are we using the correct data?"

**YES ✅ - Current implementation is CORRECT:**

1. **Student Choices Tab:**
   - ✅ Uses `getCachedStudentsByGrades()` - Fast, correct
   - ✅ Shows `assignedProject`, `assignedTeacher`, etc.
   - ✅ Filters by current quarter
   - ✅ Data comes from student cache

2. **Attendance Tab:**
   - ✅ Uses `getCachedStudentsByGrades()` - Fast, correct
   - ✅ Shows `assignedProject` as "Project" column
   - ✅ Groups by `assignedTeacher`
   - ✅ Gets grades from TODAY's date record
   - ✅ Data comes from student cache

**The current assignment fields are perfect:**
```javascript
assignedProject   // ✅ Used in both tabs
assignedTeacher   // ✅ Used for grouping
assignedLocation  // ✅ Used in title
assignedCode      // ✅ Used in Choices tab
preference        // ✅ Used in Choices tab
```

**What we need to ADD:**
```javascript
assignmentHistory: [...]  // NEW - for tracking past quarters
```

This preserves all existing functionality while adding history tracking! 🎯
