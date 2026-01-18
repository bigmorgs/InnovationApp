/**
 * ManageBacService.gs
 * Integration with ManageBac API for fetching students and syncing attendance
 */

// ManageBac API Configuration
const MANAGEBAC_API_BASE = 'https://api.managebac.com/v2';

/**
 * Get ManageBac API token from Script Properties
 * Set this once using setManageBacToken()
 */
function getManageBacToken() {
  const token = PropertiesService.getScriptProperties().getProperty('MANAGEBAC_TOKEN');
  if (!token) {
    throw new Error('ManageBac API token not configured. Run setManageBacToken() first.');
  }
  return token;
}

/**
 * Set ManageBac API token (run once)
 * @param {string} token - Your ManageBac API token
 */
function setManageBacToken(token) {
  PropertiesService.getScriptProperties().setProperty('MANAGEBAC_TOKEN', token);
  Logger.log('✅ ManageBac token saved');
}

/**
 * Make a request to ManageBac API
 * @param {string} endpoint - API endpoint (e.g., '/students')
 * @param {string} method - HTTP method (GET, PUT, POST, DELETE)
 * @param {Object} payload - Request payload (optional)
 */
function manageBacRequest(endpoint, method, payload) {
  const token = getManageBacToken();
  const url = MANAGEBAC_API_BASE + endpoint;
  
  const options = {
    method: method || 'GET',
    headers: {
      'auth-token': token,
      'Content-Type': 'application/json'
    },
    muteHttpExceptions: true
  };
  
  if (payload && (method === 'POST' || method === 'PUT')) {
    options.payload = JSON.stringify(payload);
  }
  
  Logger.log(`API Request: ${method} ${url}`);
  
  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();
  const text = response.getContentText();
  
  if (code >= 200 && code < 300) {
    return JSON.parse(text);
  } else {
    throw new Error(`ManageBac API error (${code}): ${text}`);
  }
}

/* ==================== YEAR GROUPS ==================== */

/**
 * Fetch all year groups from ManageBac
 * @returns {Array} Array of year group objects
 */
function fetchYearGroupsFromManageBac() {
  Logger.log('Fetching year groups from ManageBac...');
  
  let allYearGroups = [];
  let currentPage = 1;
  let totalPages = 1;
  
  do {
    const endpoint = `/year-groups?page=${currentPage}&per_page=200`;
    const response = manageBacRequest(endpoint, 'GET');
    
    const yearGroups = response.year_groups || [];
    allYearGroups = allYearGroups.concat(yearGroups);
    
    const meta = response.meta || {};
    totalPages = meta.total_pages || 1;
    currentPage++;
    
    Logger.log(`  Page ${currentPage - 1}/${totalPages}: ${yearGroups.length} year groups`);
    
  } while (currentPage <= totalPages);
  
  Logger.log(`✅ Fetched ${allYearGroups.length} total year groups`);
  
  return allYearGroups;
}

/**
 * Get MYP year groups only
 * @returns {Array} Array of MYP year group objects
 */
function getMYPYearGroups() {
  const allYearGroups = fetchYearGroupsFromManageBac();
  
  const mypYearGroups = allYearGroups.filter(yg => 
    !yg.archived && yg.program_code === 'myp'
  );
  
  Logger.log(`✅ Found ${mypYearGroups.length} MYP year groups`);
  
  // Log the grades for reference
  mypYearGroups.forEach(yg => {
    Logger.log(`  - ${yg.grade}: ${yg.name} (${yg.student_ids ? yg.student_ids.length : 0} students)`);
  });
  
  return mypYearGroups;
}

/**
 * Get valid MYP class_grade values
 * Returns the "grade" field from MYP year groups
 * @returns {Array} Array of grade strings (e.g., ["Year 1", "Year 2", ...])
 */
function getMYPClassGrades() {
  const mypYearGroups = getMYPYearGroups();
  return mypYearGroups.map(yg => yg.grade).filter(Boolean);
}

/**
 * Cache MYP year groups in Script Properties for faster access
 */
function cacheMYPYearGroups() {
  const mypYearGroups = getMYPYearGroups();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('MYP_YEAR_GROUPS', JSON.stringify(mypYearGroups));
  Logger.log('✅ MYP year groups cached');
  return mypYearGroups;
}

/**
 * Get cached MYP year groups (or fetch if not cached)
 */
function getCachedMYPYearGroups() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty('MYP_YEAR_GROUPS');
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Cache parse error, refetching...');
    }
  }
  
  // Not cached, fetch and cache
  return cacheMYPYearGroups();
}

/**
 * Extract grade number from ManageBac class_grade field
 * Examples: "Grade 12" → 12, "MYP Grade 8" → 8, "Year 5" → 5
 * @param {string} classGrade - The class_grade field from ManageBac
 * @returns {number} Grade number or 0 if not parseable
 */
function extractGradeNumber(classGrade) {
  if (!classGrade) return 0;
  
  // Match any number in the string
  const match = classGrade.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

/* ==================== STUDENTS ==================== */

/**
 * Fetch all students from ManageBac (non-archived only)
 * @param {number} perPage - Students per page (default 200, max 200)
 * @returns {Array} Array of student objects with ManageBac data
 */
function fetchAllStudentsFromManageBac(perPage = 200) {
  Logger.log('Fetching students from ManageBac...');
  
  let allStudents = [];
  let currentPage = 1;
  let totalPages = 1;
  
  do {
    const endpoint = `/students?archived=0&per_page=${perPage}&page=${currentPage}`;
    const response = manageBacRequest(endpoint, 'GET');
    
    const students = response.students || [];
    allStudents = allStudents.concat(students);
    
    const meta = response.meta || {};
    totalPages = meta.total_pages || 1;
    currentPage++;
    
    Logger.log(`  Page ${currentPage - 1}/${totalPages}: ${students.length} students`);
    
    // Rate limiting protection (ManageBac may have limits)
    if (currentPage <= totalPages) {
      Utilities.sleep(500); // Wait 500ms between requests
    }
    
  } while (currentPage <= totalPages);
  
  Logger.log(`✅ Fetched ${allStudents.length} total students from ManageBac`);
  
  return allStudents;
}

/**
 * Fetch MYP students only (filtered by year group grades)
 * @returns {Array} Array of MYP student objects
 */
function fetchMYPStudentsFromManageBac() {
  Logger.log('Fetching MYP students from ManageBac...');
  
  // Get valid MYP class_grade values
  const mypYearGroups = getCachedMYPYearGroups();
  const mypGrades = mypYearGroups.map(yg => yg.grade);
  
  Logger.log(`MYP grades to filter: ${mypGrades.join(', ')}`);
  
  // Fetch all non-archived students
  const allStudents = fetchAllStudentsFromManageBac();
  
  // Filter to only MYP students
  const mypStudents = allStudents.filter(s => 
    mypGrades.includes(s.class_grade)
  );
  
  Logger.log(`✅ Filtered to ${mypStudents.length} MYP students (from ${allStudents.length} total)`);
  
  // Transform to our format
  return mypStudents.map(s => ({
    managebacId: s.id,
    firstName: s.first_name || '',
    lastName: s.last_name || '',
    email: (s.email || '').toLowerCase().trim(),
    grade: extractGradeNumber(s.class_grade), // Extract number from "Year 4"
    program: s.program || '',
    classGrade: s.class_grade || '', // Keep original for reference
    studentId: s.student_id || s.identifier || '', // ManageBac student identifier
    // Initialize Innovation-specific fields
    choices: ['', '', '', ''],
    assignedProject: '',
    assignedTeacher: '',
    assignedLocation: '',
    assignedCode: '',
    assignedQuarter: null,
    preference: null,
    moveHistory: []
  }));
}

/**
 * Fetch students for specific grade numbers (6-10)
 * Filters from all MYP students
 * @param {Array} gradeNumbers - Array of grade numbers [6,7,8,9,10]
 * @returns {Array} Filtered student array
 */
function fetchStudentsByGradeNumbers(gradeNumbers) {
  const mypStudents = fetchMYPStudentsFromManageBac();
  return mypStudents.filter(s => gradeNumbers.includes(s.grade));
}

/* ==================== ATTENDANCE SYNC ==================== */

/**
 * Sync attendance to ManageBac for a specific class
 * @param {number} classId - ManageBac class ID
 * @param {Array} attendances - Array of {student_id, date, period, status, notes?}
 */
function syncAttendanceToManageBac(classId, attendances) {
  Logger.log(`Syncing ${attendances.length} attendance records to ManageBac class ${classId}...`);
  
  const endpoint = `/classes/${classId}/attendance`;
  const payload = { attendances };
  
  const result = manageBacRequest(endpoint, 'PUT', payload);
  
  Logger.log('✅ Attendance synced to ManageBac');
  return result;
}

/* ==================== TEST FUNCTIONS ==================== */

/**
 * Test ManageBac connection and display summary
 */
function testManageBacConnection() {
  Logger.log('========================================');
  Logger.log('Testing ManageBac Connection');
  Logger.log('========================================\n');
  
  try {
    // Test 1: Fetch year groups
    Logger.log('1️⃣ Fetching year groups...');
    const allYearGroups = fetchYearGroupsFromManageBac();
    Logger.log(`   ✅ Found ${allYearGroups.length} year groups`);
    
    // Test 2: Filter MYP year groups
    Logger.log('\n2️⃣ Filtering MYP year groups...');
    const mypYearGroups = allYearGroups.filter(yg => 
      !yg.archived && yg.program_code === 'myp'
    );
    Logger.log(`   ✅ Found ${mypYearGroups.length} MYP year groups:`);
    mypYearGroups.forEach(yg => {
      Logger.log(`      - ${yg.grade}: ${yg.name}`);
    });
    
    // Test 3: Fetch all students
    Logger.log('\n3️⃣ Fetching students...');
    const allStudents = fetchAllStudentsFromManageBac();
    Logger.log(`   ✅ Found ${allStudents.length} students`);
    
    // Test 4: Filter MYP students
    Logger.log('\n4️⃣ Filtering MYP students...');
    const mypGrades = mypYearGroups.map(yg => yg.grade);
    const mypStudents = allStudents.filter(s => mypGrades.includes(s.class_grade));
    Logger.log(`   ✅ Found ${mypStudents.length} MYP students`);
    
    // Show grade distribution
    const gradeCount = {};
    mypStudents.forEach(s => {
      const grade = extractGradeNumber(s.class_grade);
      gradeCount[grade] = (gradeCount[grade] || 0) + 1;
    });
    Logger.log('\n   📊 MYP Students by grade:');
    Object.keys(gradeCount).sort((a, b) => a - b).forEach(g => {
      Logger.log(`      Grade ${g}: ${gradeCount[g]} students`);
    });
    
    // Cache the year groups
    Logger.log('\n5️⃣ Caching MYP year groups...');
    cacheMYPYearGroups();
    Logger.log('   ✅ Cached');
    
    Logger.log('\n========================================');
    Logger.log('✅ ManageBac connection successful!');
    Logger.log('========================================');
    
    return true;
  } catch (e) {
    Logger.log('\n========================================');
    Logger.log(`❌ ManageBac connection failed: ${e.message}`);
    Logger.log(`   Stack: ${e.stack}`);
    Logger.log('========================================');
    return false;
  }
}

/**
 * Display ManageBac data summary
 */
function showManageBacSummary() {
  Logger.log('========================================');
  Logger.log('ManageBac Data Summary');
  Logger.log('========================================\n');
  
  // Year Groups
  Logger.log('📚 YEAR GROUPS');
  Logger.log('─'.repeat(50));
  const allYearGroups = fetchYearGroupsFromManageBac();
  const byProgram = {};
  allYearGroups.forEach(yg => {
    if (yg.archived) return;
    const prog = yg.program || 'Unknown';
    if (!byProgram[prog]) byProgram[prog] = [];
    byProgram[prog].push(yg);
  });
  
  Object.keys(byProgram).forEach(prog => {
    Logger.log(`\n${prog}: ${byProgram[prog].length} year groups`);
    byProgram[prog].forEach(yg => {
      Logger.log(`  - ${yg.grade}: ${yg.student_ids ? yg.student_ids.length : 0} students`);
    });
  });
  
  // MYP Students
  Logger.log('\n\n🎓 MYP STUDENTS');
  Logger.log('─'.repeat(50));
  const mypStudents = fetchMYPStudentsFromManageBac();
  Logger.log(`Total MYP students: ${mypStudents.length}\n`);
  
  const gradeCount = {};
  mypStudents.forEach(s => {
    gradeCount[s.grade] = (gradeCount[s.grade] || 0) + 1;
  });
  
  Logger.log('By grade:');
  Object.keys(gradeCount).sort((a, b) => a - b).forEach(g => {
    Logger.log(`  Grade ${g}: ${gradeCount[g]} students`);
  });
  
  Logger.log('\n========================================');
}

/**
 * Fetch all classes from ManageBac
 * @returns {Array} Array of class objects with id, name, grade, program
 */
function fetchClassesFromManageBac() {
  try {
    Logger.log('Fetching classes from ManageBac...');
    
    let allClasses = [];
    let currentPage = 1;
    let totalPages = 1;
    
    do {
      const endpoint = `/classes?page=${currentPage}&per_page=200`;
      Logger.log(`Fetching page ${currentPage}/${totalPages}...`);
      
      const response = manageBacRequest(endpoint, 'GET');
      
      if (!response || !response.classes) {
        throw new Error('Invalid response from ManageBac classes endpoint');
      }
      
      // Add classes from this page
      const pageClasses = response.classes.map(c => ({
        id: c.id,
        name: c.name || '',
        grade: extractGradeNumber(c.grade || ''),
        gradeOriginal: c.grade || '',
        program: c.program || '',
        subjectName: c.subject_name || '',
        subjectGroup: c.subject_group || ''
      }));
      
      allClasses = allClasses.concat(pageClasses);
      
      // Update pagination info
      if (response.meta) {
        totalPages = response.meta.total_pages || 1;
        currentPage++;
      } else {
        break;
      }
      
    } while (currentPage <= totalPages);
    
    Logger.log(`✓ Fetched ${allClasses.length} classes from ManageBac (${totalPages} pages)`);
    
    return allClasses;
  } catch (e) {
    Logger.log('Error fetching classes: ' + e.message);
    throw new Error(`Failed to fetch classes from ManageBac: ${e.message}`);
  }
}

/**
 * Fetch only MYP classes (for Innovation program)
 * @returns {Array} Array of MYP class objects
 */
function fetchMYPClassesFromManageBac() {
  const allClasses = fetchClassesFromManageBac();
  
  // Filter for IB Middle Years program only
  const mypClasses = allClasses.filter(c => 
    c.program && c.program.toLowerCase().includes('middle years')
  );
  
  Logger.log(`✓ Filtered to ${mypClasses.length} MYP classes`);
  
  return mypClasses;
}

/**
 * Test grade extraction with real ManageBac data
 */
function testGradeExtractionWithRealData() {
  Logger.log('Testing grade extraction with real ManageBac data...\n');
  
  const mypStudents = fetchMYPStudentsFromManageBac();
  
  // Get unique class_grade values
  const uniqueGrades = [...new Set(mypStudents.map(s => s.class_grade))].sort();
  
  Logger.log('Class Grade → Extracted Number:');
  Logger.log('─'.repeat(50));
  uniqueGrades.forEach(cg => {
    const extracted = extractGradeNumber(cg);
    Logger.log(`"${cg}" → ${extracted}`);
  });
}