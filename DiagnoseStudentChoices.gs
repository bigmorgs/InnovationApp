/**
 * DIAGNOSTIC: Student Choices Not Loading
 * Run this to find out why student choices aren't showing up
 */
function diagnoseStudentChoicesIssue() {
  Logger.log('═══════════════════════════════════════════════');
  Logger.log('   DIAGNOSTIC: Student Choices Not Loading');
  Logger.log('═══════════════════════════════════════════════\n');
  
  // STEP 1: Check if cache has students
  Logger.log('STEP 1: Checking Student Cache...');
  Logger.log('─'.repeat(50));
  
  try {
    const allStudents = getCachedStudents();
    Logger.log(`✓ Cache function works`);
    Logger.log(`  Students in cache: ${allStudents.length}`);
    
    if (allStudents.length === 0) {
      Logger.log('\n❌ PROBLEM FOUND: Cache is empty!');
      Logger.log('   → Students need to be synced from ManageBac');
      Logger.log('   → Run: syncStudentsFromManageBac()');
      Logger.log('\n═══════════════════════════════════════════════');
      return;
    }
    
    // Show sample
    Logger.log('\n  Sample students:');
    allStudents.slice(0, 3).forEach(s => {
      Logger.log(`    - ${s.firstName} ${s.lastName} (${s.email})`);
      Logger.log(`      Grade: ${s.grade}`);
      Logger.log(`      Has choices field: ${s.choices ? 'YES' : 'NO'}`);
      if (s.choices) {
        Logger.log(`      Choices: ${JSON.stringify(s.choices)}`);
      }
    });
    
  } catch (e) {
    Logger.log(`✗ Error getting cached students: ${e.message}`);
    Logger.log('\n═══════════════════════════════════════════════');
    return;
  }
  
  Logger.log('\n');
  
  // STEP 2: Check how many students have choices
  Logger.log('STEP 2: Analyzing Choices Data...');
  Logger.log('─'.repeat(50));
  
  const allStudents = getCachedStudents();
  const studentsWithChoices = allStudents.filter(s => s.choices && Array.isArray(s.choices) && s.choices.some(c => c));
  const studentsWithEmptyChoices = allStudents.filter(s => !s.choices || !Array.isArray(s.choices) || !s.choices.some(c => c));
  
  Logger.log(`Total students: ${allStudents.length}`);
  Logger.log(`With choices: ${studentsWithChoices.length} (${Math.round(studentsWithChoices.length/allStudents.length*100)}%)`);
  Logger.log(`Without choices: ${studentsWithEmptyChoices.length} (${Math.round(studentsWithEmptyChoices.length/allStudents.length*100)}%)`);
  
  if (studentsWithChoices.length === 0) {
    Logger.log('\n❌ PROBLEM FOUND: No students have choices!');
    Logger.log('   Possible reasons:');
    Logger.log('   1. Students haven\'t made their choices yet');
    Logger.log('   2. Choices were saved but not synced to cache');
    Logger.log('   3. Firestore data is missing choices field');
    Logger.log('\n   → Check Firestore: students/{email} documents');
    Logger.log('   → Should have "choices" field as array');
  } else {
    Logger.log(`\n✓ ${studentsWithChoices.length} students have choices`);
    Logger.log('\n  Examples with choices:');
    studentsWithChoices.slice(0, 3).forEach(s => {
      Logger.log(`    ${s.firstName} ${s.lastName}: ${JSON.stringify(s.choices)}`);
    });
  }
  
  Logger.log('\n');
  
  // STEP 3: Check Firestore directly
  Logger.log('STEP 3: Checking Firestore...');
  Logger.log('─'.repeat(50));
  
  try {
    const testEmail = allStudents[0].email;
    Logger.log(`Checking first student: ${testEmail}`);
    
    const firestoreStudent = getStudent(testEmail);
    
    if (!firestoreStudent) {
      Logger.log(`✗ Student not found in Firestore!`);
    } else {
      Logger.log(`✓ Student found in Firestore`);
      Logger.log(`  Has choices field: ${firestoreStudent.choices ? 'YES' : 'NO'}`);
      if (firestoreStudent.choices) {
        Logger.log(`  Choices in Firestore: ${JSON.stringify(firestoreStudent.choices)}`);
      }
      
      // Compare with cache
      const cachedStudent = allStudents[0];
      const firestoreChoices = JSON.stringify(firestoreStudent.choices || []);
      const cachedChoices = JSON.stringify(cachedStudent.choices || []);
      
      if (firestoreChoices === cachedChoices) {
        Logger.log(`  ✓ Cache matches Firestore`);
      } else {
        Logger.log(`  ✗ Cache DIFFERS from Firestore!`);
        Logger.log(`    Firestore: ${firestoreChoices}`);
        Logger.log(`    Cache: ${cachedChoices}`);
        Logger.log('\n❌ PROBLEM FOUND: Cache is stale!');
        Logger.log('   → Run: updateCachedStudents()');
      }
    }
  } catch (e) {
    Logger.log(`✗ Error checking Firestore: ${e.message}`);
  }
  
  Logger.log('\n');
  
  // STEP 4: Test Bootstrap Function
  Logger.log('STEP 4: Testing Bootstrap Function...');
  Logger.log('─'.repeat(50));
  
  const testEmail = allStudents[0].email;
  Logger.log(`Test email: ${testEmail}`);
  
  try {
    const student = allStudents.find(s => s.email === testEmail);
    
    if (!student) {
      Logger.log('✗ Student not found in cache (lookup failed)');
    } else {
      Logger.log('✓ Student found in cache');
      Logger.log(`  Name: ${student.firstName} ${student.lastName}`);
      Logger.log(`  Email: ${student.email}`);
      Logger.log(`  Choices field exists: ${student.choices ? 'YES' : 'NO'}`);
      Logger.log(`  Choices value: ${JSON.stringify(student.choices || null)}`);
      
      // Simulate what bootstrap returns
      const choices = student.choices || ['', '', '', ''];
      while (choices.length < 4) choices.push('');
      
      Logger.log(`  Bootstrap would return: ${JSON.stringify(choices)}`);
    }
  } catch (e) {
    Logger.log(`✗ Error in bootstrap simulation: ${e.message}`);
  }
  
  Logger.log('\n');
  
  // SUMMARY
  Logger.log('═══════════════════════════════════════════════');
  Logger.log('   SUMMARY');
  Logger.log('═══════════════════════════════════════════════');
  
  if (allStudents.length === 0) {
    Logger.log('\n❌ Cache is empty - students need to be synced');
    Logger.log('   ACTION: Run syncStudentsFromManageBac()');
  } else if (studentsWithChoices.length === 0) {
    Logger.log('\n❌ No students have choices saved');
    Logger.log('   POSSIBLE CAUSES:');
    Logger.log('   • Students haven\'t submitted choices yet');
    Logger.log('   • Choice saving is broken');
    Logger.log('   • Firestore data is missing choices field');
    Logger.log('\n   ACTION: Check student records in Firestore');
  } else {
    Logger.log('\n✓ System appears to be working!');
    Logger.log(`   ${studentsWithChoices.length} students have choices`);
    Logger.log(`   Cache is populated`);
    Logger.log(`   Bootstrap should work correctly`);
    Logger.log('\n   IF students still can\'t see choices in UI:');
    Logger.log('   • Check browser console for errors');
    Logger.log('   • Verify student is logging in with correct email');
    Logger.log('   • Test with a known student who has choices');
  }
  
  Logger.log('\n═══════════════════════════════════════════════\n');
}

/**
 * Quick fix: Refresh student cache
 */
function refreshStudentCache() {
  Logger.log('Refreshing student cache...');
  const result = updateCachedStudents();
  Logger.log(`✓ Cache updated with ${result.length} students`);
  
  const withChoices = result.filter(s => s.choices && s.choices.some(c => c));
  Logger.log(`  Students with choices: ${withChoices.length}`);
}
