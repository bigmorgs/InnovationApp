/**
 * ManageBacAttendanceService.gs
 * 
 * Service for syncing attendance to ManageBac API
 * Handles batch updates, retries, and error logging
 * 
 * API Endpoint: PUT /v2/classes/{classId}/attendance
 * Payload: { attendances: [{ student_id, date, period, status }] }
 */

/**
 * Send attendance batch to ManageBac for a specific class
 * @param {number} classId - ManageBac class ID
 * @param {Array} attendances - Array of attendance records
 * @returns {Object} Result with success status and details
 */
function sendAttendanceToManageBac(classId, attendances) {
  try {
    if (!Array.isArray(attendances) || attendances.length === 0) {
      return { ok: true, sent: 0, classId: classId };
    }
    
    Logger.log(`Sending ${attendances.length} attendance records to class ${classId}...`);
    
    const endpoint = `/classes/${classId}/attendance`;
    const payload = { attendances: attendances };
    
    const response = manageBacRequest(endpoint, 'PUT', payload);
    
    Logger.log(`✓ Sent ${attendances.length} attendance records to class ${classId}`);
    
    return {
      ok: true,
      sent: attendances.length,
      classId: classId,
      response: response
    };
    
  } catch (e) {
    Logger.log(`✗ Error sending attendance to class ${classId}: ${e.message}`);
    
    return {
      ok: false,
      error: e.message,
      classId: classId,
      sent: 0
    };
  }
}

/**
 * Send attendance batch with retry logic
 * @param {number} classId - ManageBac class ID
 * @param {Array} attendances - Array of attendance records
 * @param {number} maxRetries - Maximum retry attempts (default 3)
 * @returns {Object} Result with success status
 */
function sendAttendanceWithRetry(classId, attendances, maxRetries) {
  const retries = maxRetries || 3;
  let lastError = null;
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      Logger.log(`Attempt ${attempt}/${retries} for class ${classId}...`);
      
      const result = sendAttendanceToManageBac(classId, attendances);
      
      if (result.ok) {
        return result;
      }
      
      lastError = result.error;
      
      // Wait before retry (exponential backoff)
      if (attempt < retries) {
        const waitTime = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
        Logger.log(`Waiting ${waitTime}ms before retry...`);
        Utilities.sleep(waitTime);
      }
      
    } catch (e) {
      lastError = e.message;
      Logger.log(`Attempt ${attempt} failed: ${e.message}`);
    }
  }
  
  // All retries failed
  return {
    ok: false,
    error: lastError || 'Unknown error',
    classId: classId,
    sent: 0,
    retriesExhausted: true
  };
}

/**
 * Batch send attendance for multiple classes
 * Groups students by class and sends separate batch per class
 * @param {Array} attendanceMarks - Array of {email, date, period, status}
 * @param {string} quarter - Current quarter (Q1-Q4)
 * @returns {Object} Summary of results
 */
function batchSendAttendance(attendanceMarks, quarter) {
  try {
    Logger.log(`\n=== BATCH ATTENDANCE SYNC ===`);
    Logger.log(`Date: ${attendanceMarks[0]?.date || 'unknown'}`);
    Logger.log(`Period: ${attendanceMarks[0]?.period || 'unknown'}`);
    Logger.log(`Quarter: ${quarter}`);
    Logger.log(`Total marks: ${attendanceMarks.length}\n`);
    
    // Get all students (cached)
    const allStudents = getCachedStudents();
    
    // Group attendance by class
    const byClass = {};
    
    attendanceMarks.forEach(mark => {
      // Find student
      const student = allStudents.find(s => s.email === mark.email);
      if (!student || !student.managebacId) {
        Logger.log(`⚠ Skipping ${mark.email}: No ManageBac ID`);
        return;
      }
      
      // Find which class this student belongs to
      const classObj = getClassForStudent(student.grade, quarter);
      if (!classObj) {
        Logger.log(`⚠ Skipping ${student.firstName} ${student.lastName} (Grade ${student.grade}): No class configured for ${quarter}`);
        return;
      }
      
      // Add to class batch
      if (!byClass[classObj.managebacId]) {
        byClass[classObj.managebacId] = {
          classId: classObj.managebacId,
          className: classObj.name,
          attendances: []
        };
      }
      
      byClass[classObj.managebacId].attendances.push({
        student_id: student.managebacId,
        date: mark.date,
        period: mark.period,
        status: mark.status // 0 = absent, 1 = present
      });
    });
    
    const classBatches = Object.values(byClass);
    Logger.log(`Grouped into ${classBatches.length} class batches\n`);
    
    // Send each class batch
    const results = {
      total: attendanceMarks.length,
      sent: 0,
      failed: 0,
      classes: [],
      errors: []
    };
    
    classBatches.forEach(batch => {
      Logger.log(`\n--- Class: ${batch.className} (ID: ${batch.classId}) ---`);
      Logger.log(`Students: ${batch.attendances.length}`);
      
      const result = sendAttendanceWithRetry(batch.classId, batch.attendances, 3);
      
      if (result.ok) {
        results.sent += result.sent;
        results.classes.push({
          classId: batch.classId,
          className: batch.className,
          sent: result.sent,
          ok: true
        });
      } else {
        results.failed += batch.attendances.length;
        results.errors.push(`Class ${batch.className}: ${result.error}`);
        results.classes.push({
          classId: batch.classId,
          className: batch.className,
          error: result.error,
          ok: false
        });
      }
    });
    
    Logger.log(`\n=== SYNC COMPLETE ===`);
    Logger.log(`Sent: ${results.sent}/${results.total}`);
    Logger.log(`Failed: ${results.failed}`);
    Logger.log(`Classes: ${results.classes.length}`);
    
    return results;
    
  } catch (e) {
    Logger.log(`✗ Batch sync failed: ${e.message}`);
    return {
      ok: false,
      error: e.message,
      total: attendanceMarks.length,
      sent: 0,
      failed: attendanceMarks.length
    };
  }
}

/**
 * Get attendance status for all students on a specific date
 * Used to generate the batch for ManageBac sync
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {string} quarter - Quarter (Q1-Q4)
 * @param {number} period - Period number
 * @returns {Array} Array of attendance marks
 */
function getAttendanceMarksForDate(dateISO, quarter, period) {
  // Get students for this quarter
  const dateRecord = getDateRecord(dateISO);
  if (!dateRecord) {
    Logger.log(`No date record found for ${dateISO}`);
    return [];
  }
  
  const grades = dateRecord.grades;
  const allStudents = getCachedStudentsByGrades(grades);
  
  // Get absences from cache
  const absentEmails = getAbsencesCache(dateISO);
  
  // Build attendance marks
  const marks = [];
  
  allStudents.forEach(student => {
    if (!student.email) return;
    
    const status = absentEmails.includes(student.email) ? 0 : 1; // 0=absent, 1=present
    
    marks.push({
      email: student.email,
      date: dateISO,
      period: period,
      status: status
    });
  });
  
  Logger.log(`Generated ${marks.length} attendance marks for ${dateISO}`);
  return marks;
}
