/**
 * ConfigCacheService.gs
 * 
 * Caching layer for app configuration settings
 * Uses Properties Service for fast access
 * 
 * Cache Structure:
 * CONFIG_CACHE = JSON object of config settings
 * CONFIG_CACHE_TIMESTAMP = Last update time
 */

const CONFIG_CACHE_KEY = 'CONFIG_CACHE';
const CONFIG_CACHE_TIMESTAMP_KEY = 'CONFIG_CACHE_TIMESTAMP';

/**
 * Get config from cache (fast)
 * Falls back to Firestore if cache is empty
 * @returns {Object} Config object
 */
function getCachedConfig() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty(CONFIG_CACHE_KEY);
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Error parsing config cache: ' + e.message);
    }
  }
  
  // Cache miss - rebuild from Firestore
  return updateCachedConfig();
}

/**
 * Update config cache from Firestore
 * @returns {Object} Updated config object
 */
function updateCachedConfig() {
  const config = getConfigFromFirestore();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperty(CONFIG_CACHE_KEY, JSON.stringify(config));
  props.setProperty(CONFIG_CACHE_TIMESTAMP_KEY, new Date().getTime().toString());
  
  Logger.log('✓ Updated config cache');
  return config;
}

/**
 * Clear config cache
 */
function clearConfigCache() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(CONFIG_CACHE_KEY);
  props.deleteProperty(CONFIG_CACHE_TIMESTAMP_KEY);
  Logger.log('✓ Config cache cleared');
}

/**
 * Get config directly from Firestore (no cache)
 * Used internally by updateCachedConfig
 * @returns {Object} Config object
 */
function getConfigFromFirestore() {
  const firestore = getFirestore();
  try {
    const doc = firestore.getDocument('config/settings');
    if (doc && doc.obj) {
      return doc.obj;
    }
  } catch (e) {
    Logger.log('Config document not found, returning defaults');
  }
  
  // Return default config
  return {
    acceptingChoices: true,
    currentQuarter: 1,
    instructions: ''
  };
}
