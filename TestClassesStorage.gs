/**
 * Test Firestore classes storage
 * Run this to verify classes are being saved correctly
 */
function testClassesFirestoreStorage() {
  Logger.log('=== TESTING CLASSES FIRESTORE STORAGE ===\n');
  
  // Test 1: Save test classes
  Logger.log('Test 1: Saving test classes...');
  const testClasses = [
    {
      managebacId: 12345,
      name: "Test Class A",
      grades: [8, 9],
      quarters: ["Q1", "Q3"],
      program: "IB Middle Years"
    },
    {
      managebacId: 67890,
      name: "Test Class B",
      grades: [6, 7, 10],
      quarters: ["Q2", "Q4"],
      program: "IB Middle Years"
    }
  ];
  
  try {
    saveSelectedClassesToFirestore(testClasses);
    Logger.log('✓ Save successful\n');
  } catch (e) {
    Logger.log('✗ Save failed: ' + e.message + '\n');
    return;
  }
  
  // Test 2: Read back from Firestore
  Logger.log('Test 2: Reading from Firestore...');
  try {
    const retrieved = getInnovationClassesFromFirestore();
    Logger.log(`✓ Retrieved ${retrieved.length} classes`);
    Logger.log(JSON.stringify(retrieved, null, 2) + '\n');
  } catch (e) {
    Logger.log('✗ Read failed: ' + e.message + '\n');
    return;
  }
  
  // Test 3: Check Firestore directly
  Logger.log('Test 3: Checking Firestore document directly...');
  try {
    const db = getFirestore();
    const doc = db.getDocument('config/innovation_classes');
    
    if (doc && doc.obj) {
      Logger.log('✓ Document exists in Firestore');
      Logger.log('Document path: config/innovation_classes');
      Logger.log('Document data:');
      Logger.log(JSON.stringify(doc.obj, null, 2) + '\n');
    } else {
      Logger.log('✗ Document not found in Firestore\n');
    }
  } catch (e) {
    Logger.log('✗ Firestore check failed: ' + e.message + '\n');
  }
  
  // Test 4: Check cache
  Logger.log('Test 4: Checking cache...');
  try {
    const cached = getCachedClasses();
    Logger.log(`✓ Cache has ${cached.length} classes`);
    Logger.log(JSON.stringify(cached, null, 2) + '\n');
  } catch (e) {
    Logger.log('✗ Cache check failed: ' + e.message + '\n');
  }
  
  // Clean up test data
  Logger.log('Cleaning up test data...');
  try {
    clearAllClassesFromFirestore();
    Logger.log('✓ Test data cleaned up\n');
  } catch (e) {
    Logger.log('⚠ Cleanup failed: ' + e.message + '\n');
  }
  
  Logger.log('=== TEST COMPLETE ===');
  Logger.log('\nTo view in Firestore console:');
  Logger.log('Collection: config');
  Logger.log('Document: innovation_classes');
}

/**
 * View current classes configuration
 */
function viewCurrentClassesConfig() {
  Logger.log('=== CURRENT CLASSES CONFIGURATION ===\n');
  
  // From Firestore
  Logger.log('From Firestore:');
  const firestoreClasses = getInnovationClassesFromFirestore();
  Logger.log(`Count: ${firestoreClasses.length}`);
  if (firestoreClasses.length > 0) {
    firestoreClasses.forEach(c => {
      Logger.log(`- ${c.name} (ID: ${c.managebacId})`);
      Logger.log(`  Grades: ${c.grades.join(', ')}`);
      Logger.log(`  Quarters: ${c.quarters.join(', ')}`);
    });
  } else {
    Logger.log('(No classes configured)');
  }
  
  Logger.log('\nFrom Cache:');
  const cachedClasses = getCachedClasses();
  Logger.log(`Count: ${cachedClasses.length}`);
  if (cachedClasses.length > 0) {
    cachedClasses.forEach(c => {
      Logger.log(`- ${c.name} (ID: ${c.managebacId})`);
      Logger.log(`  Grades: ${c.grades.join(', ')}`);
      Logger.log(`  Quarters: ${c.quarters.join(', ')}`);
    });
  } else {
    Logger.log('(No classes in cache)');
  }
  
  Logger.log('\n=== END ===');
}
