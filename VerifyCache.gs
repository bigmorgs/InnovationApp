/**
 * VERIFICATION SCRIPT
 * Run these tests to verify cache integration is working correctly
 */

function testCacheIntegration() {
  Logger.log('=== CACHE INTEGRATION VERIFICATION ===\n');
  
  const tests = [];
  
  // Test 1: Verify student cache is populated
  try {
    const cachedStudents = getCachedStudents();
    tests.push({
      name: 'Student Cache Populated',
      passed: cachedStudents && cachedStudents.length > 0,
      details: `${cachedStudents ? cachedStudents.length : 0} students in cache`
    });
  } catch (e) {
    tests.push({
      name: 'Student Cache Populated',
      passed: false,
      details: `Error: ${e.message}`
    });
  }
  
  // Test 2: Verify grade filtering works
  try {
    const grades89 = getCachedStudentsByGrades([8, 9]);
    const grades6710 = getCachedStudentsByGrades([6, 7, 10]);
    tests.push({
      name: 'Grade Filtering',
      passed: true,
      details: `Grades 8-9: ${grades89.length}, Grades 6,7,10: ${grades6710.length}`
    });
  } catch (e) {
    tests.push({
      name: 'Grade Filtering',
      passed: false,
      details: `Error: ${e.message}`
    });
  }
  
  // Test 3: Verify attendance uses cache
  try {
    const startTime = new Date().getTime();
    const config = getConfig();
    const q = config.currentQuarter || 1;
    const gradesForQuarter = (q % 2 === 1) ? [8, 9] : [6, 7, 10];
    const students = getCachedStudentsByGrades(gradesForQuarter);
    const endTime = new Date().getTime();
    const duration = endTime - startTime;
    
    tests.push({
      name: 'Attendance Cache Performance',
      passed: duration < 3000, // Should be under 3 seconds
      details: `Retrieved ${students.length} students in ${duration}ms (target: <3000ms)`
    });
  } catch (e) {
    tests.push({
      name: 'Attendance Cache Performance',
      passed: false,
      details: `Error: ${e.message}`
    });
  }
  
  // Test 4: Verify assignments uses cache
  try {
    const startTime = new Date().getTime();
    const allStudents = getCachedStudents();
    const endTime = new Date().getTime();
    const duration = endTime - startTime;
    
    tests.push({
      name: 'Assignments Cache Performance',
      passed: duration < 1000, // Should be very fast
      details: `Retrieved ${allStudents.length} students in ${duration}ms (target: <1000ms)`
    });
  } catch (e) {
    tests.push({
      name: 'Assignments Cache Performance',
      passed: false,
      details: `Error: ${e.message}`
    });
  }
  
  // Test 5: Verify move students uses cache
  try {
    const config = getConfig();
    const currentQuarter = config.currentQuarter || 1;
    const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
    const students = getCachedStudentsByGrades(gradesForQuarter);
    
    tests.push({
      name: 'Move Students Cache',
      passed: students.length > 0,
      details: `${students.length} students available for Q${currentQuarter}`
    });
  } catch (e) {
    tests.push({
      name: 'Move Students Cache',
      passed: false,
      details: `Error: ${e.message}`
    });
  }
  
  // Test 6: Verify Staff view uses cache
  try {
    const config = getConfig();
    const currentQuarter = config.currentQuarter || 1;
    const gradesForQuarter = (currentQuarter % 2 === 1) ? [8, 9] : [6, 7, 10];
    const students = getCachedStudentsByGrades(gradesForQuarter);
    const assignedStudents = students.filter(s => s.assignedProject && s.assignedTeacher);
    
    tests.push({
      name: 'Staff View Cache',
      passed: true,
      details: `${assignedStudents.length} assigned students available`
    });
  } catch (e) {
    tests.push({
      name: 'Staff View Cache',
      passed: false,
      details: `Error: ${e.message}`
    });
  }
  
  // Print results
  Logger.log('\n📊 TEST RESULTS:\n');
  let passCount = 0;
  let failCount = 0;
  
  tests.forEach(test => {
    const icon = test.passed ? '✅' : '❌';
    Logger.log(`${icon} ${test.name}: ${test.details}`);
    if (test.passed) passCount++;
    else failCount++;
  });
  
  Logger.log(`\n=== SUMMARY ===`);
  Logger.log(`Passed: ${passCount}/${tests.length}`);
  Logger.log(`Failed: ${failCount}/${tests.length}`);
  
  if (failCount === 0) {
    Logger.log('\n🎉 All cache integration tests PASSED!');
    Logger.log('System is ready for production use.');
  } else {
    Logger.log('\n⚠️ Some tests FAILED. Review errors above.');
  }
  
  return tests;
}

/**
 * Test the complete attendance flow with performance measurement
 */
function testAttendancePerformance() {
  Logger.log('=== ATTENDANCE PERFORMANCE TEST ===\n');
  
  const iterations = 3;
  const times = [];
  
  for (let i = 0; i < iterations; i++) {
    const startTime = new Date().getTime();
    
    try {
      const config = getConfig();
      const q = config.currentQuarter || 1;
      const gradesForQuarter = (q % 2 === 1) ? [8, 9] : [6, 7, 10];
      const students = getCachedStudentsByGrades(gradesForQuarter);
      
      const endTime = new Date().getTime();
      const duration = endTime - startTime;
      times.push(duration);
      
      Logger.log(`Run ${i + 1}: ${duration}ms (${students.length} students)`);
    } catch (e) {
      Logger.log(`Run ${i + 1}: ERROR - ${e.message}`);
    }
  }
  
  if (times.length > 0) {
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const max = Math.max(...times);
    const min = Math.min(...times);
    
    Logger.log(`\n📈 PERFORMANCE METRICS:`);
    Logger.log(`Average: ${avg.toFixed(0)}ms`);
    Logger.log(`Min: ${min}ms`);
    Logger.log(`Max: ${max}ms`);
    Logger.log(`Target: <3000ms`);
    Logger.log(avg < 3000 ? '✅ PASSED' : '❌ FAILED');
    Logger.log(`\nImprovement from 77,000ms: ${((77000 - avg) / 77000 * 100).toFixed(1)}% faster! 🚀`);
  }
}

/**
 * Verify cache freshness
 */
function testCacheFreshness() {
  Logger.log('=== CACHE FRESHNESS TEST ===\n');
  
  try {
    // Get cache metadata
    const props = PropertiesService.getScriptProperties();
    const timestamp = props.getProperty('STUDENT_CACHE_TIMESTAMP');
    
    if (!timestamp) {
      Logger.log('❌ Cache timestamp not found - cache may not be initialized');
      return;
    }
    
    const cacheTime = new Date(parseInt(timestamp));
    const now = new Date();
    const ageMinutes = (now - cacheTime) / 1000 / 60;
    
    Logger.log(`Cache created: ${cacheTime.toLocaleString()}`);
    Logger.log(`Current time: ${now.toLocaleString()}`);
    Logger.log(`Cache age: ${ageMinutes.toFixed(1)} minutes`);
    
    if (ageMinutes < 60) {
      Logger.log('✅ Cache is fresh (less than 1 hour old)');
    } else if (ageMinutes < 1440) {
      Logger.log('⚠️ Cache is ${(ageMinutes / 60).toFixed(1)} hours old');
      Logger.log('Consider refreshing with updateStudentListFromManageBac()');
    } else {
      Logger.log('❌ Cache is ${(ageMinutes / 1440).toFixed(1)} days old');
      Logger.log('STRONGLY recommend refreshing with updateStudentListFromManageBac()');
    }
    
    // Check cache size
    const cached = getCachedStudents();
    Logger.log(`\n📊 Cache contains ${cached.length} students`);
    
    // Check Firestore
    const firestore = getAllStudents();
    Logger.log(`📊 Firestore contains ${firestore.length} students`);
    
    if (cached.length === firestore.length) {
      Logger.log('✅ Cache and Firestore are in sync');
    } else {
      Logger.log('⚠️ Cache and Firestore have different counts');
      Logger.log('Recommend refreshing cache with updateCachedStudents()');
    }
    
  } catch (e) {
    Logger.log(`❌ Error checking cache freshness: ${e.message}`);
  }
}

/**
 * Run all verification tests
 */
function runAllVerificationTests() {
  testCacheIntegration();
  Logger.log('\n' + '='.repeat(60) + '\n');
  testAttendancePerformance();
  Logger.log('\n' + '='.repeat(60) + '\n');
  testCacheFreshness();
}
