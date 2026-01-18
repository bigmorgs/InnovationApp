# 🎯 Innovation Activity Management - Quick Reference Card

## 🔄 Common Operations

### Sync Students from ManageBac
```javascript
updateStudentListFromManageBac()
```
**When to use**: Start of quarter, new students added, student info changes
**Duration**: ~30 seconds
**Output**: "✓ Updated N students in cache"

---

### Refresh Cache Only (Without ManageBac Sync)
```javascript
updateCachedStudents()
```
**When to use**: Cache seems stale but Firestore is current
**Duration**: ~5 seconds

---

### Run Student Assignments
```javascript
assignProjectsFair()
```
**When to use**: After students have made their choices
**Duration**: ~10 seconds
**Output**: "Assigned X/Y students. Unassigned: Z"

---

### Check System Health
```javascript
runAllVerificationTests()
```
**When to use**: Weekly maintenance, troubleshooting
**Duration**: ~10 seconds
**Output**: Test results with pass/fail status

---

### View Cache Status
```javascript
testCacheFreshness()
```
**When to use**: Check if cache needs refreshing
**Output**: Cache age, student count, sync status

---

### Clean Old Attendance Records
```javascript
cleanupOldAttendance()
```
**When to use**: Automated (runs via trigger) or manual cleanup
**Duration**: ~5 seconds
**Output**: Number of records cleaned up

---

### Get Student Info
```javascript
getStudent('student@email.com')
```
**Output**: Student object with all fields

---

### Get Config Settings
```javascript
getConfig()
```
**Output**: Current quarter, accepting choices status, period

---

### Update Config Settings
```javascript
setAdminSettings(acceptingChoices, quarter, period)
```
**Example**: `setAdminSettings(true, 2, 1)` - Open choices for Q2, Period 1

---

## 📊 Performance Benchmarks

| Operation | Old System | New System | Improvement |
|-----------|-----------|------------|-------------|
| Load Attendance | 77 seconds | <3 seconds | **96% faster** |
| Load Students | 15 seconds | <1 second | **93% faster** |
| Assign Projects | 45 seconds | <10 seconds | **78% faster** |

---

## 👥 User Roles Quick Reference

| Role | Attendance | Absences | Choices | Move | Settings | Staff |
|------|-----------|----------|---------|------|----------|-------|
| **Student** | ❌ | ❌ | View own | ❌ | ❌ | ❌ |
| **Staff** | ❌ | ❌ | View all (read-only) | ❌ | ❌ | ❌ |
| **Admin** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Super** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 🎓 Grade Distribution by Quarter

| Quarter | Grades | Typical Count |
|---------|--------|---------------|
| Q1 | 8, 9 | ~104 students |
| Q2 | 6, 7, 10 | ~159 students |
| Q3 | 8, 9 | ~104 students |
| Q4 | 6, 7, 10 | ~159 students |

---

## 🔧 Troubleshooting Commands

### Problem: Slow performance
```javascript
testAttendancePerformance()
```

### Problem: Missing students
```javascript
updateStudentListFromManageBac()
```

### Problem: Cache out of sync
```javascript
updateCachedStudents()
```

### Problem: Need to verify specific student
```javascript
const student = getStudent('email@school.com');
Logger.log(JSON.stringify(student, null, 2));
```

---

## 📅 Quarterly Workflow

**Week Before Quarter Starts:**
1. ✅ Sync students: `updateStudentListFromManageBac()`
2. ✅ Update settings to new quarter in Admin UI
3. ✅ Verify activities are set for correct quarters

**First Week of Quarter:**
1. ✅ Open choice selection in Admin UI
2. ✅ Monitor student submissions
3. ✅ Answer student questions

**After Deadline:**
1. ✅ Close choice selection in Admin UI
2. ✅ Run assignments: `assignProjectsFair()`
3. ✅ Review unassigned students
4. ✅ Manually assign remaining students if needed

**Throughout Quarter:**
1. ✅ Take daily attendance
2. ✅ Move students as needed (Super only)
3. ✅ Export absences for reporting

---

## 🆘 Emergency Procedures

### All Students Missing
```javascript
// 1. Check Firestore
const firestore = getAllStudents();
Logger.log(`Firestore: ${firestore.length} students`);

// 2. Rebuild cache
updateStudentListFromManageBac();

// 3. Verify
const cached = getCachedStudents();
Logger.log(`Cache: ${cached.length} students`);
```

### Attendance Not Loading
```javascript
// 1. Check attendance cache
const props = PropertiesService.getScriptProperties();
const keys = props.getKeys();
const attKeys = keys.filter(k => k.startsWith('ATT_'));
Logger.log(`Attendance records: ${attKeys.length}`);

// 2. Test performance
testAttendancePerformance();
```

### Student Can't Access App
```javascript
// 1. Find student
const student = getStudent('email@school.com');
if (!student) {
  Logger.log('Student not found - needs to be synced');
  // Run: updateStudentListFromManageBac()
}

// 2. Check if student is in correct grade range
Logger.log(`Student grade: ${student.grade}`);
// MYP students should be grades 6-10
```

---

## 📧 Contact & Support

**System Administrator**: [Your Name]
**Email**: [Your Email]
**Documentation**: See DEPLOYMENT_GUIDE.md
**Handoff Doc**: See handoff document for architecture details

---

**Pro Tip**: Bookmark this page and keep it handy during quarter transitions! 📌
