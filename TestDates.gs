/**
 * Test date parsing with your CSV data
 */
function testDateParsing() {
  const testDates = [
    "25/08/2025",
    "25/09/2025",
    "07/10/2025",
    "14/10/2025",
    "21/01/2026",
    "08/04/2026"
  ];
  
  Logger.log("=== DATE PARSING TEST ===\n");
  
  testDates.forEach(dateStr => {
    const parsed = parseFlexibleDate(dateStr);
    Logger.log(`${dateStr} → ${parsed}`);
  });
  
  Logger.log("\n=== CHECKING FIRESTORE ===\n");
  
  // Check what's actually in Firestore
  const dates = getAllDatesFromFirestore();
  Logger.log(`Total dates in Firestore: ${dates.length}`);
  
  if (dates.length > 0) {
    Logger.log("\nFirst 5 dates:");
    dates.slice(0, 5).forEach(d => {
      Logger.log(JSON.stringify(d));
    });
  }
  
  Logger.log("\n=== CHECKING CACHE ===\n");
  
  // Clear and refresh cache
  clearDatesCache();
  const cached = getCachedDates();
  Logger.log(`Total dates in cache: ${cached.length}`);
  
  if (cached.length > 0) {
    Logger.log("\nFirst 5 cached dates:");
    cached.slice(0, 5).forEach(d => {
      Logger.log(JSON.stringify(d));
    });
  }
}
