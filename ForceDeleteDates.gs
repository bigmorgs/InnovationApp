/**
 * MANUAL FIX: Force delete all dates from Firestore
 * Run this, then try uploading your CSV again
 */
function forceDeleteAllDates() {
  Logger.log("=== FORCE DELETE ALL DATES ===\n");
  
  // Get current count
  const beforeCount = getAllDatesFromFirestore().length;
  Logger.log(`Dates before delete: ${beforeCount}`);
  
  // Delete all
  const deleted = deleteAllDatesFromFirestore();
  Logger.log(`Deleted: ${deleted} dates`);
  
  // Verify deletion
  const afterCount = getAllDatesFromFirestore().length;
  Logger.log(`Dates after delete: ${afterCount}`);
  
  // Clear cache too
  clearDatesCache();
  Logger.log("Cache cleared");
  
  if (afterCount === 0) {
    Logger.log("\n✅ SUCCESS: All dates deleted. Now upload your CSV in the UI.");
  } else {
    Logger.log(`\n❌ WARNING: ${afterCount} dates still remain`);
    
    // Try deleting manually
    const db = getFirestore();
    const remaining = getAllDatesFromFirestore();
    Logger.log("\nDeleting remaining dates manually:");
    remaining.forEach(d => {
      try {
        Logger.log(`Deleting: ${d.id}`);
        db.deleteDocument(`dates/${d.id}`);
      } catch (e) {
        Logger.log(`  Error: ${e.message}`);
      }
    });
    
    // Final check
    const finalCount = getAllDatesFromFirestore().length;
    Logger.log(`\nFinal count: ${finalCount}`);
  }
}

/**
 * Parse a test CSV line to verify parsing works
 */
function testParseCsvLine() {
  const testLine = "Q1,25/08/2025,6,7,10,3,5";
  Logger.log("Testing CSV line: " + testLine);
  
  const parts = testLine.split(',').map(p => p.trim());
  Logger.log("Parts: " + JSON.stringify(parts));
  
  // Assuming quarter-first format
  const quarter = parts[0];
  const dateRaw = parts[1];
  const gradeA = parts[2];
  const gradeB = parts[3];
  const gradeC = parts[4];
  const period = parts[5];
  const day = parts[6];
  
  Logger.log(`Quarter: ${quarter}`);
  Logger.log(`Date raw: ${dateRaw}`);
  
  const dateISO = parseFlexibleDate(dateRaw);
  Logger.log(`Date parsed: ${dateISO}`);
  
  const grades = [gradeA, gradeB, gradeC]
    .map(g => parseInt(g))
    .filter(g => !isNaN(g) && g >= 6 && g <= 10);
  
  Logger.log(`Grades: ${JSON.stringify(grades)}`);
  Logger.log(`Period: ${period}`);
  Logger.log(`Day: ${day}`);
  
  const dateObj = {
    date: dateISO,
    quarter: quarter,
    grades: grades,
    period: parseInt(period),
    day: parseInt(day)
  };
  
  Logger.log("\nFinal object:");
  Logger.log(JSON.stringify(dateObj, null, 2));
}
