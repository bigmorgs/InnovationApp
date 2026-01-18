/**
 * ActivitiesService.gs
 * 
 * Business logic for activities management
 * Handles validation, code generation, and updates
 */

/**
 * Get all activities (cached)
 * @returns {Array} Array of activity objects
 */
function getAllActivities() {
  return getCachedActivities();
}

/**
 * Get activity by code
 * @param {string} code - Activity code
 * @returns {Object|null} Activity object or null
 */
function getActivityByCode(code) {
  return getCachedActivityByCode(code);
}

/**
 * Get activity by project name
 * @param {string} projectName - Project name
 * @returns {Object|null} Activity object or null
 */
function getActivityByName(projectName) {
  return getCachedActivityByName(projectName);
}

/**
 * Save activity (add or update)
 * @param {Object} activity - Activity data
 * @returns {Object} Saved activity with generated code
 */
function saveActivity(activity) {
  // Validate required fields
  if (!activity.project || !activity.project.trim()) {
    throw new Error('Project name is required');
  }
  if (!activity.teacher || !activity.teacher.trim()) {
    throw new Error('Teacher is required');
  }
  if (!activity.location || !activity.location.trim()) {
    throw new Error('Location is required');
  }
  if (!activity.max || activity.max < 1) {
    throw new Error('Max students must be at least 1');
  }
  
  // Auto-generate code if not provided or if it's a new activity
  const isNewActivity = !activity.code || !activityCodeExists(activity.code);
  
  if (isNewActivity) {
    activity.code = generateUniqueActivityCode(activity.project);
  }
  
  // Validate code uniqueness (for manual codes)
  const existing = getActivityByCode(activity.code);
  if (existing && existing.project !== activity.project) {
    throw new Error(`Code "${activity.code}" is already in use by "${existing.project}"`);
  }
  
  // Ensure defaults
  if (!activity.archived) activity.archived = false;
  if (!activity.quarters) activity.quarters = [];
  if (!activity.teacherTotal) activity.teacherTotal = 0;
  if (!activity.projectTotal) activity.projectTotal = 0;
  
  // Save to Firestore
  setActivityToFirestore(activity.code, activity);
  
  // Update cache
  updateCachedActivities();
  
  return activity;
}

/**
 * Archive activity (soft delete)
 * @param {string} code - Activity code
 * @returns {Object} Archived activity
 */
function archiveActivity(code) {
  const activity = getActivityByCode(code);
  if (!activity) {
    throw new Error(`Activity with code "${code}" not found`);
  }
  
  activity.archived = true;
  activity.archivedDate = new Date().toISOString();
  
  setActivityToFirestore(code, activity);
  updateCachedActivities();
  
  Logger.log(`Archived activity: ${code} - ${activity.project}`);
  return activity;
}

/**
 * Restore archived activity
 * @param {string} code - Activity code
 * @returns {Object} Restored activity
 */
function restoreActivity(code) {
  const activity = getActivityByCode(code);
  if (!activity) {
    throw new Error(`Activity with code "${code}" not found`);
  }
  
  activity.archived = false;
  activity.archivedDate = null;
  
  setActivityToFirestore(code, activity);
  updateCachedActivities();
  
  Logger.log(`Restored activity: ${code} - ${activity.project}`);
  return activity;
}

/**
 * Delete activity permanently (use with caution!)
 * @param {string} code - Activity code
 * @returns {boolean} Success status
 */
function deleteActivity(code) {
  const activity = getActivityByCode(code);
  if (!activity) {
    throw new Error(`Activity with code "${code}" not found`);
  }
  
  // Check if any students are currently assigned
  const students = getCachedStudents();
  const assigned = students.filter(s => s.assignedCode === code);
  
  if (assigned.length > 0) {
    throw new Error(`Cannot delete activity: ${assigned.length} students are currently assigned. Archive instead.`);
  }
  
  deleteActivityFromFirestore(code);
  updateCachedActivities();
  
  Logger.log(`Deleted activity: ${code} - ${activity.project}`);
  return true;
}

/**
 * Generate unique activity code from project name
 * @param {string} projectName - Project name
 * @returns {string} Unique code
 */
function generateUniqueActivityCode(projectName) {
  // Remove all non-alphanumeric characters and spaces
  let base = projectName.replace(/[^a-zA-Z0-9]/g, '');
  
  // Take first 5 characters (or less if shorter)
  base = base.substring(0, 5);
  
  // If base is empty, use a generic prefix
  if (!base) {
    base = 'ACT';
  }
  
  let code = base;
  let counter = 1;
  
  // Keep trying until we find a unique code
  while (activityCodeExists(code)) {
    code = base + counter;
    counter++;
  }
  
  Logger.log(`Generated code "${code}" for project "${projectName}"`);
  return code;
}

/**
 * Update activity totals after assignment algorithm runs
 * Calculates teacherTotal and projectTotal for each activity
 * @returns {Object} Summary of totals
 */
function updateActivityTotals() {
  const students = getCachedStudents();
  const activities = getCachedActivities();
  
  // Count students by teacher and project
  const teacherCounts = {};
  const projectCounts = {};
  
  students.forEach(s => {
    if (s.assignedCode) {
      projectCounts[s.assignedCode] = (projectCounts[s.assignedCode] || 0) + 1;
    }
    if (s.assignedTeacher) {
      teacherCounts[s.assignedTeacher] = (teacherCounts[s.assignedTeacher] || 0) + 1;
    }
  });
  
  // Update each activity
  let updated = 0;
  activities.forEach(a => {
    const oldProjectTotal = a.projectTotal || 0;
    const oldTeacherTotal = a.teacherTotal || 0;
    
    a.projectTotal = projectCounts[a.code] || 0;
    a.teacherTotal = teacherCounts[a.teacher] || 0;
    
    // Only save if changed
    if (a.projectTotal !== oldProjectTotal || a.teacherTotal !== oldTeacherTotal) {
      setActivityToFirestore(a.code, a);
      updated++;
    }
  });
  
  if (updated > 0) {
    updateCachedActivities();
    Logger.log(`Updated totals for ${updated} activities`);
  }
  
  return {
    activitiesUpdated: updated,
    teacherCounts,
    projectCounts
  };
}

/**
 * Get activities for UI (formatted for display)
 * @param {boolean} includeArchived - Include archived activities
 * @returns {Array} Array of formatted activity objects
 */
function getActivitiesForUI(includeArchived = false) {
  let activities = getCachedActivities();
  
  // Get current quarter from config
  const config = getConfig();
  const currentQuarter = `Q${config.currentQuarter || 1}`;
  
  if (!includeArchived) {
    activities = activities.filter(a => !a.archived);
  }
  
  return activities.map(a => {
    // Determine if active in current quarter
    const noQuartersSpecified = !a.quarters || a.quarters.length === 0;
    const offeredThisQuarter = noQuartersSpecified || a.quarters.includes(currentQuarter);
    const isActive = !a.archived && offeredThisQuarter;
    
    return {
      code: a.code,
      project: a.project,
      teacher: a.teacher,
      location: a.location,
      max: a.max,
      projectTotal: a.projectTotal || 0,
      teacherTotal: a.teacherTotal || 0,
      archived: a.archived || false,
      quarters: a.quarters || [],
      currentQuarter: currentQuarter,
      offeredThisQuarter: offeredThisQuarter,
      isActive: isActive,
      overCapacity: (a.projectTotal || 0) > a.max
    };
  });
}
