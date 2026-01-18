/**
 * Test staff caching system
 */
function testStaffCaching() {
  Logger.log('=== TESTING STAFF CACHING ===\n');
  
  // Step 1: Check cache status
  Logger.log('Step 1: Checking cache status...');
  const cacheInfo = getStaffCacheInfo();
  Logger.log(`Cache timestamp: ${cacheInfo.timestamp}`);
  Logger.log(`Cache count: ${cacheInfo.count}`);
  Logger.log(`Cache fresh: ${cacheInfo.isFresh ? 'YES' : 'NO'}\n`);
  
  // Step 2: Get staff from Firestore directly
  Logger.log('Step 2: Getting staff from Firestore...');
  const firestoreStaff = getAllStaffFromFirestore();
  Logger.log(`Staff in Firestore: ${firestoreStaff.length}`);
  
  if (firestoreStaff.length > 0) {
    Logger.log('\nFirst 3 staff members:');
    firestoreStaff.slice(0, 3).forEach(s => {
      Logger.log(`- ${s.name} (${s.email}) - ${s.role}`);
    });
  }
  Logger.log('');
  
  // Step 3: Refresh cache
  Logger.log('Step 3: Refreshing cache...');
  const updated = updateCachedStaff();
  Logger.log(`✓ Cache updated with ${updated.length} staff members\n`);
  
  // Step 4: Test cached retrieval
  Logger.log('Step 4: Testing cached retrieval...');
  const cachedStaff = getCachedStaff();
  Logger.log(`Staff from cache: ${cachedStaff.length}`);
  
  if (cachedStaff.length > 0) {
    Logger.log('\nFirst 3 cached staff:');
    cachedStaff.slice(0, 3).forEach(s => {
      Logger.log(`- ${s.name} (${s.email}) - ${s.role}`);
    });
  }
  Logger.log('');
  
  // Step 5: Compare
  Logger.log('Step 5: Comparing Firestore vs Cache...');
  const match = firestoreStaff.length === cachedStaff.length;
  Logger.log(`Count match: ${match ? 'YES ✓' : 'NO ✗'}`);
  Logger.log(`Firestore: ${firestoreStaff.length}`);
  Logger.log(`Cache: ${cachedStaff.length}\n`);
  
  // Step 6: Test getStaffListForEditor
  Logger.log('Step 6: Testing getStaffListForEditor...');
  try {
    // This needs to be run by a Super user
    const result = getStaffListForEditor();
    Logger.log(`✓ Function returned successfully`);
    Logger.log(`Headers: ${result.headers.join(', ')}`);
    Logger.log(`Rows: ${result.rows.length}`);
    Logger.log(`Rows is array: ${Array.isArray(result.rows) ? 'YES ✓' : 'NO ✗'}`);
    
    if (result.rows.length > 0) {
      Logger.log(`\nFirst row: ${JSON.stringify(result.rows[0])}`);
    }
  } catch (e) {
    Logger.log(`✗ Error: ${e.message}`);
  }
  
  Logger.log('\n=== TEST COMPLETE ===');
  Logger.log('\nSummary:');
  Logger.log(`- Firestore has ${firestoreStaff.length} staff members`);
  Logger.log(`- Cache has ${cachedStaff.length} staff members`);
  Logger.log(`- Cache is ${match ? 'synchronized ✓' : 'out of sync ✗'}`);
}

/**
 * Initialize staff cache (run once)
 */
function initializeStaffCache() {
  Logger.log('Initializing staff cache...');
  const staff = updateCachedStaff();
  Logger.log(`✓ Staff cache initialized with ${staff.length} members`);
  
  if (staff.length > 0) {
    Logger.log('\nStaff members:');
    staff.forEach(s => {
      Logger.log(`- ${s.name || '(no name)'} <${s.email}> - ${s.role || 'Admin'}`);
    });
  }
}
