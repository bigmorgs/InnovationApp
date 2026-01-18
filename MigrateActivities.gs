/**
 * MigrateActivities.gs
 * 
 * One-time migration script to import activities from CSV
 * Run once to populate Firestore with initial activity data
 */

/**
 * Migrate activities from CSV data to Firestore
 * Based on Innovation_Choices_8___9_-_Activities.csv
 */
function migrateActivitiesFromCSV() {
  Logger.log('=== MIGRATING ACTIVITIES FROM CSV ===\n');
  
  // CSV data from Innovation_Choices_8___9_-_Activities.csv
  const csvData = [
    ["Project","Teacher","Location","Code","Max","Teacher Total","Project Total"],
    ["EViE","Mr Justin","EViE Room (3-37a)","EViE","20","14","14"],
    ["Fantastic Flying Machines","Mr Paul","Chemistry Lab (6-37)","Flight","16","7","7"],
    ["Schools Dragsters","Mr Harvey","Room 7-14","Dragsters","16","19","19"],
    ["Wind Turbine Mini-Generator","Mr Kennedy","7-25","Turbine","20","2","1"],
    ["Solar-Powered Model Car","Mr Kennedy","7-25","Solar","20","","0"],
    ["Sustainable Interior Design Model","Mr Kennedy","7-25","IntDes","20","","0"],
    ["Zero Waste Campaign","Mr Kennedy","7-25","Zero","20","","1"],
    ["Golf Tee Micro-Business","Mr Morgan","DT Workshop","GolfTee","20","6","1"],
    ["Giant Scrabble Board","Mr Morgan","DT Workshop","Scrabble","20","","0"],
    ["Build a Wind Tunnel","Mr Morgan","DT Workshop","Tunnel","20","","4"],
    ["Minecraft","Mr Morgan","Room 7-14","Minecraft","1","1","1"],
    ["Silver Plated Wire Jewellery","Ms Shikin","DT Workshop","Jewellery","12","12","12"],
    ["Upcycling - Cushions","Ms MJ","DT Textiles Workshop","Cushions","22","18","6"],
    ["Upcycling - Garments","Ms MJ","DT Textiles Workshop","Garments","22","","1"],
    ["Upcycling - The Ugly Doll","Ms MJ","DT Textiles Workshop","Doll","22","","5"],
    ["Fabric Creation","Ms MJ","DT Textiles Workshop","Fabric","22","","3"],
    ["Level 1 Plant Door Display","Ms MJ","DT Textiles Workshop","CrochetDoor","22","","0"],
    ["Cielo Tejido (Woven sky)","Ms MJ","DT Textiles Workshop","CrochetSky","22","","3"],
    ["Jammin' Sessions","Ms Abigail","Music Room","Jam","16","4","4"],
    ["Ceramic Lights","Ms Sheena","Art Room","Lights","16","16","9"],
    ["Ceramic Piggy banks","Ms Sheena","Art Room","Piggy","16","","7"]
  ];
  
  // Skip header row
  const dataRows = csvData.slice(1);
  
  let successCount = 0;
  let errorCount = 0;
  const errors = [];
  
  dataRows.forEach((row, index) => {
    try {
      const [project, teacher, location, code, max, teacherTotal, projectTotal] = row;
      
      // Parse numbers
      const maxNum = parseInt(max) || 20;
      const teacherTotalNum = parseInt(teacherTotal) || 0;
      const projectTotalNum = parseInt(projectTotal) || 0;
      
      // Create activity object
      const activity = {
        code: code,
        project: project,
        teacher: teacher,
        location: location,
        max: maxNum,
        teacherTotal: teacherTotalNum,
        projectTotal: projectTotalNum,
        archived: false,
        quarters: [], // Will be set manually or all quarters by default
        createdDate: new Date().toISOString(),
        lastModified: new Date().toISOString(),
        archivedDate: null
      };
      
      // Save to Firestore
      setActivityToFirestore(code, activity);
      
      Logger.log(`✓ ${code}: ${project}`);
      successCount++;
      
    } catch (e) {
      Logger.log(`✗ Row ${index + 1}: ${e.message}`);
      errors.push({ row: index + 1, error: e.message });
      errorCount++;
    }
  });
  
  // Update cache after all imports
  updateCachedActivities();
  
  // Summary
  Logger.log('\n=== MIGRATION COMPLETE ===');
  Logger.log(`✓ Success: ${successCount}`);
  Logger.log(`✗ Errors: ${errorCount}`);
  
  if (errors.length > 0) {
    Logger.log('\nErrors:');
    errors.forEach(e => Logger.log(`  Row ${e.row}: ${e.error}`));
  }
  
  // Show what was created
  Logger.log('\nActivities created:');
  const activities = getCachedActivities();
  activities.forEach(a => {
    Logger.log(`  ${a.code}: ${a.project} (${a.teacher}) - Max: ${a.max}, Total: ${a.projectTotal}`);
  });
  
  return {
    success: successCount,
    errors: errorCount,
    total: dataRows.length
  };
}

/**
 * Verify migration results
 */
function verifyActivitiesMigration() {
  Logger.log('=== VERIFYING ACTIVITIES ===\n');
  
  const activities = getCachedActivities();
  
  Logger.log(`Total activities: ${activities.length}`);
  Logger.log(`Active: ${activities.filter(a => !a.archived).length}`);
  Logger.log(`Archived: ${activities.filter(a => a.archived).length}`);
  
  Logger.log('\nActivities by teacher:');
  const byTeacher = {};
  activities.forEach(a => {
    if (!byTeacher[a.teacher]) byTeacher[a.teacher] = [];
    byTeacher[a.teacher].push(a.project);
  });
  
  Object.keys(byTeacher).sort().forEach(teacher => {
    Logger.log(`  ${teacher}: ${byTeacher[teacher].length} activities`);
    byTeacher[teacher].forEach(p => Logger.log(`    - ${p}`));
  });
  
  Logger.log('\nCapacity check:');
  let totalMax = 0;
  let totalAssigned = 0;
  activities.forEach(a => {
    totalMax += a.max;
    totalAssigned += a.projectTotal || 0;
    if ((a.projectTotal || 0) > a.max) {
      Logger.log(`  ⚠️  ${a.project}: ${a.projectTotal}/${a.max} (OVER CAPACITY)`);
    }
  });
  
  Logger.log(`\nTotal capacity: ${totalMax}`);
  Logger.log(`Total assigned: ${totalAssigned}`);
  Logger.log(`Available spots: ${totalMax - totalAssigned}`);
}
