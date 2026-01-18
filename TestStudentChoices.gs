/**
 * Test student choices loading
 * Run this to verify students are loading with their choices
 */
function testStudentChoicesLoading() {
  Logger.log('=== TESTING STUDENT CHOICES LOADING ===\n');
  
  // Test 1: Check cache has students
  Logger.log('Test 1: Checking student cache...');
  const allStudents = getCachedStudents();
  Logger.log(`Total students in cache: ${allStudents.length}`);
  
  if (allStudents.length === 0) {
    Logger.log('✗ No students in cache!');
    Logger.log('  → Run syncStudentsFromManageBac() first\n');
    return;
  }
  
  Logger.log(`✓ Cache has ${allStudents.length} students\n`);
  
  // Test 2: Check which students have choices
  Logger.log('Test 2: Checking students with choices...');
  const studentsWithChoices = allStudents.filter(s => s.choices && s.choices.length > 0);
  Logger.log(`Students with choices: ${studentsWithChoices.length}/${allStudents.length}`);
  
  if (studentsWithChoices.length > 0) {
    Logger.log('\nFirst 5 students with choices:');
    studentsWithChoices.slice(0, 5).forEach(s => {
      Logger.log(`- ${s.firstName} ${s.lastName} (${s.email})`);
      Logger.log(`  Choices: ${JSON.stringify(s.choices)}`);
    });
  }
  Logger.log('');
  
  // Test 3: Test getBootstrap for a student
  Logger.log('Test 3: Testing getBootstrap()...');
  
  if (allStudents.length === 0) {
    Logger.log('✗ No students to test\n');
    return;
  }
  
  const testStudent = allStudents[0];
  Logger.log(`Testing with: ${testStudent.email}`);
  
  try {
    // Temporarily set user context
    const originalEmail = Session.getActiveUser().getEmail();
    
    // This won't work from script, but show what would happen
    Logger.log('\nWhat getBootstrap would return:');
    const cachedStudent = allStudents.find(s => s.email === testStudent.email);
    
    if (!cachedStudent) {
      Logger.log('✗ Student not found in cache');
    } else {
      Logger.log(`✓ Student found: ${cachedStudent.firstName} ${cachedStudent.lastName}`);
      Logger.log(`  Email: ${cachedStudent.email}`);
      Logger.log(`  Grade: ${cachedStudent.grade}`);
      Logger.log(`  Choices: ${JSON.stringify(cachedStudent.choices || [])}`);
    }
  } catch (e) {
    Logger.log('Note: Cannot test full bootstrap from script (needs user context)');
  }
  
  Logger.log('\n=== TEST COMPLETE ===');
  Logger.log('\nSummary:');
  Logger.log(`- Total students in cache: ${allStudents.length}`);
  Logger.log(`- Students with choices: ${studentsWithChoices.length}`);
  Logger.log(`- Cache is working: ${allStudents.length > 0 ? 'YES ✓' : 'NO ✗'}`);
}

/**
 * Check a specific student's data
 * @param {string} email - Student email
 */
function checkStudentData(email) {
  if (!email) {
    Logger.log('Usage: checkStudentData("student@example.com")');
    return;
  }
  
  Logger.log(`=== CHECKING STUDENT: ${email} ===\n`);
  
  // Check in cache
  Logger.log('From Cache:');
  const allStudents = getCachedStudents();
  const cachedStudent = allStudents.find(s => s.email === email);
  
  if (!cachedStudent) {
    Logger.log('✗ Student NOT found in cache\n');
  } else {
    Logger.log('✓ Student found in cache');
    Logger.log(JSON.stringify(cachedStudent, null, 2));
    Logger.log('');
  }
  
  // Check in Firestore
  Logger.log('From Firestore:');
  const firestoreStudent = getStudent(email);
  
  if (!firestoreStudent) {
    Logger.log('✗ Student NOT found in Firestore\n');
  } else {
    Logger.log('✓ Student found in Firestore');
    Logger.log(JSON.stringify(firestoreStudent, null, 2));
    Logger.log('');
  }
  
  // Compare
  if (cachedStudent && firestoreStudent) {
    Logger.log('Comparison:');
    Logger.log(`Choices match: ${JSON.stringify(cachedStudent.choices) === JSON.stringify(firestoreStudent.choices) ? 'YES ✓' : 'NO ✗'}`);
    if (JSON.stringify(cachedStudent.choices) !== JSON.stringify(firestoreStudent.choices)) {
      Logger.log(`  Cache: ${JSON.stringify(cachedStudent.choices)}`);
      Logger.log(`  Firestore: ${JSON.stringify(firestoreStudent.choices)}`);
    }
  }
  
  Logger.log('\n=== END ===');
}
