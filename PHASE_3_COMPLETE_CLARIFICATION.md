# 🎯 Complete Clarification - Activities & Assignment History

## ✅ CONFIRMED: Data Flow Understanding

### Q1 → Q3 Workflow (EXACTLY RIGHT)
```
Q1:
  1. Students enter choices → choices["Activity X", "Activity Y", ...]
  2. Algorithm runs → assignedProject = "Activity X"
                   → assignedCode = "EvIE"
  3. Attendance uses assignedProject ✓
  4. Quarter ends

Q3 Starts:
  1. Admin "Clear Choices" 
     → choices = ["","","",""]
     → assignedProject STILL = "Activity X" (KEEP from Q1)
     → assignedCode STILL = "EvIE" (KEEP from Q1)
  
  2. Students enter NEW choices
     → UI blocks "Activity X" as first choice (using assignedCode!)
  
  3. Algorithm runs 
     → assignedProject = "Activity A" (OVERWRITES)
     → assignedCode = "Solar" (OVERWRITES)
  
  4. BEFORE overwriting, save to history:
     assignmentHistory.push({
       quarter: "Q1",
       year: 2024,
       project: "Activity X",  // OLD assignment
       code: "EvIE"            // OLD code - CRITICAL for blocking!
     })
  
  5. Attendance now uses assignedProject = "Activity A" ✓
```

---

## 🎯 KEY INSIGHT: Use CODE not PROJECT NAME

### Why Codes Matter

**Problem with Project Names:**
```javascript
// Year 1, Q1: Student does "EViE"
assignedProject = "EViE"

// Year 2: Teacher renames it to "Electric Vehicle Engineering"
// Database now has "Electric Vehicle Engineering" instead of "EViE"

// Block won't work!
if (choices[0] === "EViE") // FAILS - name changed!
```

**Solution with Codes:**
```javascript
// Year 1, Q1: Student does "EViE"
assignedCode = "EViE"  // Code NEVER changes

// Year 2: Project renamed, but code stays same
project = "Electric Vehicle Engineering"
code = "EViE"  // SAME!

// Block WORKS!
if (choiceCode === "EViE") // SUCCESS - code unchanged!
```

### Updated Assignment History Structure
```javascript
assignmentHistory: [
  {
    quarter: "Q1",
    year: 2024,
    project: "EViE",                    // Display name (can change)
    code: "EViE",                       // CRITICAL - for blocking (never changes)
    teacher: "Mr Justin",
    location: "EViE Room (3-37a)",
    assignedDate: "2024-09-15"
  },
  {
    quarter: "Q3",
    year: 2025,
    project: "Solar-Powered Model Car",
    code: "Solar",                      // Used for blocking
    teacher: "Mr Kennedy",
    location: "7-25",
    assignedDate: "2025-01-20"
  }
]
```

---

## 🗂️ ACTIVITIES (PROJECTS) MANAGEMENT

### Firestore Structure: `activities/{code}`

**Document ID:** `code` (e.g., "EViE", "Solar", "Dragsters")

**Document Data:**
```javascript
{
  code: "EViE",                    // PRIMARY KEY (auto-generated if needed)
  project: "EViE",                 // Display name
  teacher: "Mr Justin",
  location: "EViE Room (3-37a)",
  max: 20,                         // Max students allowed
  
  // Calculated fields (updated after algorithm runs)
  teacherTotal: 14,                // Total students assigned to this teacher
  projectTotal: 14,                // Total students assigned to this project
  
  // Management fields
  archived: false,                 // Don't show in student dropdown
  quarters: ["Q1", "Q3"],          // Which quarters is this offered (optional)
  
  // Metadata
  createdDate: "2024-01-15",
  lastModified: "2025-01-17",
  archivedDate: null
}
```

### Code Auto-Generation

When admin adds new activity without code:
```javascript
function generateActivityCode(projectName) {
  // Remove spaces, take first 3-5 chars, check uniqueness
  let base = projectName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 5);
  let code = base;
  let counter = 1;
  
  // Check if code exists
  while (activityCodeExists(code)) {
    code = base + counter;
    counter++;
  }
  
  return code;
}

// Example:
"Electric Vehicle Engineering" → "Elect" → Check exists → "Elect1" if exists
"Solar-Powered Model Car" → "Solar" → Check exists → "Solar" if unique
```

---

## 📊 ACTIVITIES TAB UI (Super Only)

### Table Display
```
Project Name                    | Teacher    | Location      | Code      | Max | Active | Actions
--------------------------------|------------|---------------|-----------|-----|--------|----------
EViE                           | Mr Justin  | EViE Room     | EViE      | 20  | ✓      | Edit Delete
Solar-Powered Model Car        | Mr Kennedy | 7-25          | Solar     | 20  | ✓      | Edit Delete
Wind Turbine Mini-Generator    | Mr Kennedy | 7-25          | Turbine   | 20  | ✓      | Edit Delete
[OLD] Giant Scrabble Board     | Mr Morgan  | DT Workshop   | Scrabble  | 20  | ✗      | Edit Restore
```

### Features

**1. Add New Activity**
```html
<md-filled-button id="add-activity-btn">
  <svg slot="icon">...</svg>
  Add Activity
</md-filled-button>
```

**Dialog:**
```
┌─────────────────────────────────────┐
│ Add New Activity                    │
├─────────────────────────────────────┤
│ Project Name: [________________]    │
│ Teacher:      [________________]    │
│ Location:     [________________]    │
│ Code:         [____] (auto)         │
│ Max Students: [20__]                │
│ Quarters:     ☑Q1 ☐Q2 ☑Q3 ☐Q4      │
│                                     │
│ [Cancel]  [Save Activity]           │
└─────────────────────────────────────┘
```

**2. Edit Activity**
- Same dialog, pre-filled
- Code is READ-ONLY (can't change existing codes!)
- Can archive/restore

**3. Archive Activity**
- Click "Archive" button
- Sets `archived: true`
- Activity disappears from student dropdown
- Still visible in admin table with visual indicator
- Can be restored

**4. Search/Filter**
- Search by project name, teacher, code
- Filter: ☐ Show Archived

**5. Stats Display**
- After algorithm runs, show teacherTotal and projectTotal
- Warning if projectTotal > max

---

## 🔄 UPDATED STUDENT DATA STRUCTURE

### Current Fields (Keep)
```javascript
{
  email: "student@igbis.edu.my",
  firstName: "John",
  lastName: "Doe",
  grade: 8,
  choices: ["EViE", "Solar", "Dragsters", ""],  // Project NAMES
  
  // Current assignment (from LAST algorithm run)
  assignedProject: "EViE",         // Project NAME
  assignedCode: "EViE",            // Project CODE - NEW FIELD!
  assignedTeacher: "Mr Justin",
  assignedLocation: "EViE Room (3-37a)",
  preference: 1
}
```

### New Field: assignedCode
```javascript
// Add to student object
assignedCode: "EViE"  // Store code alongside assignedProject
```

### Updated Assignment History
```javascript
assignmentHistory: [
  {
    quarter: "Q1",
    year: 2024,
    project: "EViE",              // Display name
    code: "EViE",                 // CRITICAL - for blocking
    teacher: "Mr Justin",
    location: "EViE Room (3-37a)",
    assignedDate: "2024-09-15"
  }
]
```

---

## 🚫 FIRST CHOICE BLOCKING LOGIC

### Use Codes, Not Names!

```javascript
// Get student's past activity CODES
function getBlockedActivityCodes(student) {
  const blocked = [];
  
  // 1. Add CURRENT assignedCode (from previous quarter)
  if (student.assignedCode) {
    blocked.push(student.assignedCode);
  }
  
  // 2. Add ALL codes from history
  if (student.assignmentHistory) {
    student.assignmentHistory.forEach(h => {
      if (h.code && !blocked.includes(h.code)) {
        blocked.push(h.code);
      }
    });
  }
  
  return blocked;
}

// Example result:
// ["EViE", "Solar", "Dragsters"]  // Student did these in past
```

### UI Filtering (Enter Choices)

```javascript
function rebuildFirstChoiceDropdown() {
  const blockedCodes = getBlockedActivityCodes(STUDENT);  // ["EViE", "Solar"]
  const allActivities = ACTIVITIES;  // From bootstrap
  
  const firstChoice = document.getElementById('choice-0');
  firstChoice.innerHTML = '<option value="">— None —</option>';
  
  allActivities.forEach(activity => {
    const opt = document.createElement('option');
    opt.value = activity.code;  // Store CODE in value
    opt.textContent = activity.project;  // Display NAME
    
    // Block if student did this before
    if (blockedCodes.includes(activity.code)) {
      opt.disabled = true;
      opt.textContent += ' ✓ (Already completed)';
      opt.style.color = '#999';
    }
    
    firstChoice.appendChild(opt);
  });
}
```

---

## 🔧 ALGORITHM UPDATES

### Before Algorithm Runs - Save Current Assignment to History

```javascript
function assignProjectsFair() {
  const config = getConfig();
  const currentQuarter = config.currentQuarter;
  const currentYear = new Date().getFullYear();
  
  const students = getCachedStudentsByGrades([8, 9]); // Or current grades
  
  // STEP 1: Save current assignments to history (before overwriting!)
  students.forEach(student => {
    if (student.assignedCode && student.assignedProject) {
      // Only save if they have a current assignment
      saveToHistory(student, currentQuarter, currentYear);
    }
  });
  
  // STEP 2: Run fair assignment algorithm
  // ... existing algorithm code ...
  
  // STEP 3: After assigning, update assignedCode
  students.forEach(student => {
    if (student.assignedProject) {
      // Look up the activity to get its code
      const activity = getActivityByName(student.assignedProject);
      student.assignedCode = activity ? activity.code : '';
      
      // Save to Firestore
      updateStudent(student.email, {
        assignedProject: student.assignedProject,
        assignedCode: student.assignedCode,
        assignedTeacher: student.assignedTeacher,
        assignedLocation: student.assignedLocation,
        preference: student.preference
      });
    }
  });
}

function saveToHistory(student, quarterNum, year) {
  const historyEntry = {
    quarter: `Q${quarterNum}`,
    year: year,
    project: student.assignedProject,
    code: student.assignedCode,           // CRITICAL!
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
```

---

## 📋 IMPLEMENTATION PHASES

### Phase 3A: Activities Management
- [ ] Create Activities Firestore structure (`activities/{code}`)
- [ ] Migrate existing activities from CSV
- [ ] Create ActivitiesCacheService (fast access)
- [ ] Build Activities tab UI (Super only)
- [ ] Add/Edit/Archive activities
- [ ] Auto-generate unique codes
- [ ] Search/filter functionality
- [ ] Update bootstrap to include activities

### Phase 3B: Assignment History with Codes
- [ ] Add `assignedCode` field to students
- [ ] Update assignment algorithm to:
  - Save current to history BEFORE running
  - Store codes in history
  - Update assignedCode after assigning
- [ ] Migration: Add codes to existing assignedProject
- [ ] Update cache to include assignedCode

### Phase 3C: Clear Choices Function
- [ ] Create `clearChoicesForGrades()` backend
- [ ] KEEP assignedProject and assignedCode
- [ ] Clear only choices array
- [ ] Add "RESET" confirmation UI
- [ ] Dynamic buttons from innovation_classes

### Phase 3D: First Choice Validation
- [ ] Update bootstrap to include blocked codes
- [ ] Filter first choice dropdown by CODE
- [ ] Visual indicator for completed activities
- [ ] Server-side validation

---

## ✅ ANSWERS TO YOUR QUESTIONS

### 1. Assignment History Storage
**Answer:** Save to history RIGHT BEFORE algorithm overwrites
```javascript
// Before running algorithm:
saveCurrentToHistory()  // Saves Q1 assignment
runAlgorithm()          // Overwrites with Q3 assignment
```

### 2. Blocking Logic
**Answer:** Use CODES from assignmentHistory + current assignedCode
```javascript
const blocked = [
  student.assignedCode,  // Current (Q1)
  ...student.assignmentHistory.map(h => h.code)  // All past
]
```

### 3. Clear Choices Workflow
**Answer:** Clear choices ONLY, keep assignments
```javascript
clearChoicesForGrades() {
  student.choices = ["", "", "", ""]
  // KEEP assignedProject, assignedCode, etc.
}
```

### 4. Activities Management
**Answer:** YES to everything!
- ✅ Activities tab for Super users
- ✅ Auto-generate unique codes
- ✅ Archive instead of delete
- ✅ Codes never shown in UI (backend only)
- ✅ Project names shown in UI (can change)

---

## 🎯 CRITICAL SUCCESS FACTORS

1. **Always use CODES for blocking** (not project names)
2. **Save to history BEFORE algorithm runs** (not after)
3. **Never delete activities** (archive flag)
4. **Codes are auto-generated and unique** (admin doesn't manage)
5. **Clear choices keeps assignments** (until algorithm runs)

Perfect? 🎯
