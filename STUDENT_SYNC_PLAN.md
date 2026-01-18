# 🔄 Student Sync from ManageBac - Complete Plan

## 🎯 Requirements

### Business Rules
1. **Never delete students until:**
   - Graduated from Grade 10, OR
   - Marked as "Left school"
   
2. **Update student data:**
   - ✅ Grade (increments each year)
   - ✅ Name (if changed in ManageBac)
   - ✅ Email (if changed in ManageBac)
   - ✅ ManageBac ID
   
3. **Preserve Innovation data:**
   - ✅ choices (current quarter selections)
   - ✅ assignedProject, assignedTeacher, etc.
   - ✅ assignmentHistory (all past quarters)
   - ✅ All Innovation-specific fields

4. **Handle new students:**
   - Add with blank Innovation fields
   - Initialize with empty choices array

---

## 📊 Data Merging Strategy

### Student in BOTH ManageBac AND Firestore
**Action:** UPDATE (merge)
```javascript
{
  // FROM MANAGEBAC (always overwrite)
  managebacId: 12345,
  firstName: "John",      // May have changed
  lastName: "Doe",        // May have changed
  email: "new@igbis.edu", // May have changed
  grade: 9,               // UPDATED (was 8)
  program: "IB MYP",
  classGrade: "Year 4",
  studentId: "S12345",
  
  // FROM FIRESTORE (preserve)
  choices: ["Activity A", "Activity B", "", ""],
  assignedProject: "Activity A",
  assignedTeacher: "Teacher X",
  assignedLocation: "Room 123",
  assignedCode: "ABC",
  preference: 1,
  assignmentHistory: [
    { quarter: "Q1", year: 2024, project: "Activity X" },
    { quarter: "Q3", year: 2025, project: "Activity A" }
  ],
  moveHistory: [...]
}
```

### Student in ManageBac but NOT in Firestore
**Action:** ADD (new student)
```javascript
{
  // FROM MANAGEBAC
  managebacId: 67890,
  firstName: "Jane",
  lastName: "Smith",
  email: "jane@igbis.edu",
  grade: 6,
  program: "IB MYP",
  classGrade: "Year 1",
  studentId: "S67890",
  
  // INITIALIZE INNOVATION FIELDS
  choices: ["", "", "", ""],
  assignedProject: "",
  assignedTeacher: "",
  assignedLocation: "",
  assignedCode: "",
  preference: null,
  assignmentHistory: [],
  moveHistory: []
}
```

### Student in Firestore but NOT in ManageBac
**Check status:**

#### Case A: Grade 10 or below → KEEP (might be temporary ManageBac issue)
```javascript
// Student still in system but not in ManageBac
// Mark as "inactive" but don't delete
{
  ...existingData,
  inactive: true,
  inactiveDate: "2025-01-17",
  inactiveReason: "Not found in ManageBac sync"
}
```

#### Case B: Grade 11+ → ARCHIVE (graduated)
```javascript
// Move to archived_students collection
// Or add graduated flag
{
  ...existingData,
  archived: true,
  graduatedDate: "2025-06-15",
  archivedDate: "2025-01-17"
}
```

---

## 🔧 Implementation

### Function 1: syncStudentsFromManageBac()

```javascript
/**
 * Sync students from ManageBac to Firestore
 * Smart merging: Updates ManageBac data, preserves Innovation data
 * Never deletes students unless graduated or inactive
 * 
 * @param {boolean} dryRun - If true, only report what would change
 * @returns {Object} Sync results
 */
function syncStudentsFromManageBac(dryRun = false) {
  Logger.log('=== SYNCING STUDENTS FROM MANAGEBAC ===');
  Logger.log(`Dry run: ${dryRun ? 'YES' : 'NO'}\n`);
  
  const startTime = new Date();
  
  // 1. Fetch all MYP students from ManageBac
  Logger.log('Step 1: Fetching students from ManageBac...');
  const managebacStudents = fetchMYPStudentsFromManageBac();
  Logger.log(`✓ Fetched ${managebacStudents.length} students from ManageBac\n`);
  
  // 2. Get all current students from Firestore
  Logger.log('Step 2: Loading students from Firestore...');
  const firestoreStudents = getAllStudentsFromFirestore();
  Logger.log(`✓ Loaded ${firestoreStudents.length} students from Firestore\n`);
  
  // 3. Create lookup maps
  const mbMap = new Map(); // email -> managebac student
  const fsMap = new Map(); // email -> firestore student
  
  managebacStudents.forEach(s => {
    if (s.email) mbMap.set(s.email.toLowerCase(), s);
  });
  
  firestoreStudents.forEach(s => {
    if (s.email) fsMap.set(s.email.toLowerCase(), s);
  });
  
  // 4. Process students
  const results = {
    updated: [],
    added: [],
    inactive: [],
    graduated: [],
    unchanged: [],
    errors: []
  };
  
  // 4a. UPDATE or ADD students from ManageBac
  Logger.log('Step 3: Processing ManageBac students...');
  managebacStudents.forEach(mbStudent => {
    const email = mbStudent.email.toLowerCase();
    const fsStudent = fsMap.get(email);
    
    try {
      if (fsStudent) {
        // Student exists - check if update needed
        const needsUpdate = 
          fsStudent.grade !== mbStudent.grade ||
          fsStudent.firstName !== mbStudent.firstName ||
          fsStudent.lastName !== mbStudent.lastName ||
          fsStudent.managebacId !== mbStudent.managebacId;
        
        if (needsUpdate) {
          if (!dryRun) {
            mergeStudentData(email, mbStudent, fsStudent);
          }
          results.updated.push({
            email,
            oldGrade: fsStudent.grade,
            newGrade: mbStudent.grade,
            changes: getChanges(fsStudent, mbStudent)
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
      results.errors.push({
        email,
        error: e.message
      });
    }
  });
  
  // 4b. CHECK for students in Firestore but not in ManageBac
  Logger.log('\nStep 4: Checking for missing students...');
  firestoreStudents.forEach(fsStudent => {
    const email = fsStudent.email.toLowerCase();
    
    // Skip if student is in ManageBac
    if (mbMap.has(email)) return;
    
    // Skip if already archived
    if (fsStudent.archived || fsStudent.inactive) return;
    
    try {
      const grade = fsStudent.grade || 0;
      
      if (grade >= 11) {
        // Graduated - archive
        if (!dryRun) {
          archiveStudent(email, 'Graduated (Grade 11+)');
        }
        results.graduated.push({
          email,
          name: `${fsStudent.firstName} ${fsStudent.lastName}`,
          grade: grade
        });
      } else if (grade >= 6 && grade <= 10) {
        // Should be in ManageBac but isn't - mark inactive
        if (!dryRun) {
          markStudentInactive(email, 'Not found in ManageBac sync');
        }
        results.inactive.push({
          email,
          name: `${fsStudent.firstName} ${fsStudent.lastName}`,
          grade: grade
        });
      }
    } catch (e) {
      results.errors.push({
        email,
        error: e.message
      });
    }
  });
  
  // 5. Update cache
  if (!dryRun) {
    Logger.log('\nStep 5: Updating cache...');
    updateCachedStudents();
    Logger.log('✓ Cache updated\n');
  }
  
  // 6. Report results
  const duration = ((new Date() - startTime) / 1000).toFixed(1);
  
  Logger.log('\n=== SYNC COMPLETE ===');
  Logger.log(`Duration: ${duration}s`);
  Logger.log(`\nResults:`);
  Logger.log(`  Added: ${results.added.length}`);
  Logger.log(`  Updated: ${results.updated.length}`);
  Logger.log(`  Unchanged: ${results.unchanged.length}`);
  Logger.log(`  Marked inactive: ${results.inactive.length}`);
  Logger.log(`  Graduated/Archived: ${results.graduated.length}`);
  Logger.log(`  Errors: ${results.errors.length}`);
  
  if (results.added.length > 0) {
    Logger.log('\nNew students added:');
    results.added.forEach(s => Logger.log(`  - ${s.name} (${s.email}) - Grade ${s.grade}`));
  }
  
  if (results.updated.length > 0) {
    Logger.log('\nStudents updated:');
    results.updated.forEach(s => {
      Logger.log(`  - ${s.email}: ${s.changes.join(', ')}`);
    });
  }
  
  if (results.inactive.length > 0) {
    Logger.log('\n⚠️ Students marked inactive (not in ManageBac):');
    results.inactive.forEach(s => Logger.log(`  - ${s.name} (${s.email}) - Grade ${s.grade}`));
  }
  
  if (results.graduated.length > 0) {
    Logger.log('\n🎓 Students archived (graduated):');
    results.graduated.forEach(s => Logger.log(`  - ${s.name} (${s.email}) - Grade ${s.grade}`));
  }
  
  if (results.errors.length > 0) {
    Logger.log('\n❌ Errors:');
    results.errors.forEach(e => Logger.log(`  - ${e.email}: ${e.error}`));
  }
  
  return results;
}

/**
 * Merge ManageBac data with existing Firestore data
 * Preserves all Innovation-specific fields
 */
function mergeStudentData(email, managebacData, firestoreData) {
  const merged = {
    // FROM MANAGEBAC (overwrite)
    managebacId: managebacData.managebacId,
    firstName: managebacData.firstName,
    lastName: managebacData.lastName,
    email: managebacData.email,
    grade: managebacData.grade,
    program: managebacData.program,
    classGrade: managebacData.classGrade,
    studentId: managebacData.studentId,
    
    // FROM FIRESTORE (preserve)
    choices: firestoreData.choices || ['', '', '', ''],
    assignedProject: firestoreData.assignedProject || '',
    assignedTeacher: firestoreData.assignedTeacher || '',
    assignedLocation: firestoreData.assignedLocation || '',
    assignedCode: firestoreData.assignedCode || '',
    preference: firestoreData.preference,
    assignmentHistory: firestoreData.assignmentHistory || [],
    moveHistory: firestoreData.moveHistory || [],
    
    // Update metadata
    lastSyncedFromManageBac: new Date().toISOString(),
    inactive: false // Clear inactive flag if set
  };
  
  updateStudent(email, merged);
}

/**
 * Add new student from ManageBac
 */
function addNewStudent(managebacData) {
  const student = {
    // FROM MANAGEBAC
    managebacId: managebacData.managebacId,
    firstName: managebacData.firstName,
    lastName: managebacData.lastName,
    email: managebacData.email,
    grade: managebacData.grade,
    program: managebacData.program,
    classGrade: managebacData.classGrade,
    studentId: managebacData.studentId,
    
    // INITIALIZE INNOVATION FIELDS
    choices: ['', '', '', ''],
    assignedProject: '',
    assignedTeacher: '',
    assignedLocation: '',
    assignedCode: '',
    preference: null,
    assignmentHistory: [],
    moveHistory: [],
    
    // Metadata
    addedFromManageBac: new Date().toISOString(),
    lastSyncedFromManageBac: new Date().toISOString()
  };
  
  setStudent(managebacData.email, student);
}

/**
 * Mark student as inactive (not in ManageBac but not graduated)
 */
function markStudentInactive(email, reason) {
  updateStudent(email, {
    inactive: true,
    inactiveDate: new Date().toISOString(),
    inactiveReason: reason
  });
}

/**
 * Archive graduated student
 */
function archiveStudent(email, reason) {
  updateStudent(email, {
    archived: true,
    archivedDate: new Date().toISOString(),
    archivedReason: reason
  });
}

/**
 * Get list of changes between old and new student data
 */
function getChanges(oldData, newData) {
  const changes = [];
  
  if (oldData.grade !== newData.grade) {
    changes.push(`Grade ${oldData.grade} → ${newData.grade}`);
  }
  if (oldData.firstName !== newData.firstName) {
    changes.push(`First name changed`);
  }
  if (oldData.lastName !== newData.lastName) {
    changes.push(`Last name changed`);
  }
  if (oldData.managebacId !== newData.managebacId) {
    changes.push(`ManageBac ID updated`);
  }
  
  return changes;
}
```

---

## 🎨 UI Implementation

### Admin Tab - Add Sync Button

```html
<div style="margin-top:16px;">
  <div class="title" style="font-size:1rem;">Sync Students from ManageBac</div>
  <div class="muted" style="margin-bottom:8px;">
    Updates student names and grades from ManageBac.
    Preserves all Innovation data (choices, assignments, history).
  </div>
  
  <md-filled-button id="sync-students-btn">
    <svg slot="icon" viewBox="0 0 24 24" style="width:18px;height:18px;fill:currentColor">
      <path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z"/>
    </svg>
    Sync from ManageBac
  </md-filled-button>
  
  <md-outlined-button id="sync-preview-btn" style="margin-left:8px;">
    Preview Changes
  </md-outlined-button>
  
  <div id="sync-results" style="margin-top:12px; display:none;">
    <!-- Results displayed here -->
  </div>
</div>
```

### JavaScript

```javascript
function wireSyncStudentsUI() {
  const syncBtn = document.getElementById('sync-students-btn');
  const previewBtn = document.getElementById('sync-preview-btn');
  const resultsDiv = document.getElementById('sync-results');
  
  if (previewBtn) {
    previewBtn.addEventListener('click', () => {
      showLoading('Previewing changes...');
      google.script.run
        .withSuccessHandler(results => {
          hideLoading();
          displaySyncResults(results, true); // true = preview mode
        })
        .withFailureHandler(err => {
          hideLoading();
          alert('Error: ' + (err.message || err));
        })
        .syncStudentsFromManageBac(true); // dryRun = true
    });
  }
  
  if (syncBtn) {
    syncBtn.addEventListener('click', () => {
      const confirmed = confirm(
        'Sync students from ManageBac?\n\n' +
        'This will:\n' +
        '• Add new MYP students\n' +
        '• Update grades and names\n' +
        '• Preserve all Innovation data\n' +
        '• Mark missing students as inactive\n\n' +
        'Click "Preview Changes" first to see what will change.'
      );
      
      if (!confirmed) return;
      
      showLoading('Syncing students from ManageBac...');
      google.script.run
        .withSuccessHandler(results => {
          hideLoading();
          displaySyncResults(results, false); // false = actual sync
          showToast(`Sync complete: ${results.added.length} added, ${results.updated.length} updated`);
        })
        .withFailureHandler(err => {
          hideLoading();
          alert('Error: ' + (err.message || err));
        })
        .syncStudentsFromManageBac(false); // dryRun = false
    });
  }
}

function displaySyncResults(results, isPreview) {
  const resultsDiv = document.getElementById('sync-results');
  
  let html = `<div style="padding:12px; background:rgba(0,0,0,0.05); border-radius:8px;">`;
  html += `<div style="font-weight:500; margin-bottom:8px;">${isPreview ? '📋 Preview' : '✅ Sync Complete'}</div>`;
  
  html += `<div style="display:grid; gap:4px; font-size:0.9rem;">`;
  html += `<div>✅ Added: ${results.added.length}</div>`;
  html += `<div>🔄 Updated: ${results.updated.length}</div>`;
  html += `<div>➖ Unchanged: ${results.unchanged.length}</div>`;
  
  if (results.inactive.length > 0) {
    html += `<div>⚠️ Marked inactive: ${results.inactive.length}</div>`;
  }
  if (results.graduated.length > 0) {
    html += `<div>🎓 Archived: ${results.graduated.length}</div>`;
  }
  if (results.errors.length > 0) {
    html += `<div style="color:red;">❌ Errors: ${results.errors.length}</div>`;
  }
  html += `</div>`;
  
  // Show details for added students
  if (results.added.length > 0 && results.added.length <= 10) {
    html += `<div style="margin-top:8px; font-size:0.85rem;">`;
    html += `<div style="font-weight:500;">New students:</div>`;
    results.added.forEach(s => {
      html += `<div style="margin-left:8px;">• ${s.name} (Grade ${s.grade})</div>`;
    });
    html += `</div>`;
  }
  
  html += `</div>`;
  
  resultsDiv.innerHTML = html;
  resultsDiv.style.display = 'block';
}
```

---

## 📋 Implementation Checklist

- [ ] Create `syncStudentsFromManageBac(dryRun)` function
- [ ] Create helper functions: mergeStudentData, addNewStudent, etc.
- [ ] Add sync button to Admin tab UI
- [ ] Add preview button to Admin tab UI
- [ ] Wire up event handlers
- [ ] Test with dry run first
- [ ] Test actual sync
- [ ] Verify data preservation (choices, history)
- [ ] Verify grade updates work
- [ ] Test inactive marking
- [ ] Document sync process for admins

---

## 🎯 Key Features

1. **Smart Merging:** ManageBac data overwrites, Innovation data preserved
2. **Safe:** Dry run mode to preview changes
3. **Never Deletes:** Only marks inactive or archived
4. **Grade Progression:** Updates grades automatically
5. **New Student Handling:** Initializes with blank Innovation fields
6. **Detailed Reporting:** Shows exactly what changed
7. **Error Handling:** Continues on error, reports at end
8. **Cache Update:** Refreshes cache after sync

This gives you full control over student data while ensuring nothing is lost! 🎓
