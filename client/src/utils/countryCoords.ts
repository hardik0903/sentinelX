// client/src/utils/countryCoords.ts
export type LatLng = { lat: number; lng: number };

/**
 * Mapping of city/country names to coordinates.
 * - Keys must exactly match strings seen in the API payload.
 * - Try to keep consistent formatting: "City, Country"
 * - Added common countries & capitals for better coverage.
 */
const countryCoords: Record<string, LatLng> = {
  // City-level (standardized with comma + space)
  "Accra, Ghana": { lat: 5.6037, lng: -0.187 },
  "Addis Ababa, Ethiopia": { lat: 8.9806, lng: 38.7578 },
  "Amman, Jordan": { lat: 31.9454, lng: 35.9284 },
  "Ankara, Turkey": { lat: 39.9334, lng: 32.8597 },
  "Athens, Greece": { lat: 37.9838, lng: 23.7275 },
  "Berlin, Germany": { lat: 52.52, lng: 13.405 },
  "Budapest, Hungary": { lat: 47.4979, lng: 19.0402 },
  "Caracas, Venezuela": { lat: 10.4806, lng: -66.9036 },
  "Chittagong, Bangladesh": { lat: 22.3569, lng: 91.7832 },
  "Colombo, Sri Lanka": { lat: 6.9271, lng: 79.8612 },
  "Dakar, Senegal": { lat: 14.7167, lng: -17.4677 },
  "Damascus, Syria": { lat: 33.5138, lng: 36.2765 },
  "Dhaka, Bangladesh": { lat: 23.8103, lng: 90.4125 },
  "Harare, Zimbabwe": { lat: -17.8252, lng: 31.0335 },
  "Hyderabad, India": { lat: 17.385, lng: 78.4867 },
  "Islamabad, Pakistan": { lat: 33.6844, lng: 73.0479 },
  "Istanbul, Turkey": { lat: 41.0082, lng: 28.9784 },
  "Kabul, Afghanistan": { lat: 34.5553, lng: 69.2075 },
  "Kampala, Uganda": { lat: 0.3476, lng: 32.5825 },
  "Karachi, Pakistan": { lat: 24.8607, lng: 67.0011 },
  "Kashmir, India": { lat: 34.0837, lng: 74.7973 },
  "Kathmandu, Nepal": { lat: 27.7172, lng: 85.324 },
  "Lahore, Pakistan": { lat: 31.5204, lng: 74.3587 },
  "Lima, Peru": { lat: -12.0464, lng: -77.0428 },
  "Lisbon, Portugal": { lat: 38.7223, lng: -9.1393 },
  "London, UK": { lat: 51.5074, lng: -0.1278 },
  "Minnesota, USA": { lat: 46.7296, lng: -94.6859 },
  "Montevideo, Uruguay": { lat: -34.9011, lng: -56.1645 },
  "Mumbai, India": { lat: 19.076, lng: 72.8777 },
  "New Delhi, India": { lat: 28.6139, lng: 77.209 },
  "Paris, France": { lat: 48.8566, lng: 2.3522 },
  "Pretoria, South Africa": { lat: -25.7479, lng: 28.2293 },
  "Quebec, Canada": { lat: 46.8139, lng: -71.208 },
  "Quito, Ecuador": { lat: -0.1807, lng: -78.4678 },
  "Riyadh, Saudi Arabia": { lat: 24.7136, lng: 46.6753 },
  "Santiago, Chile": { lat: -33.4489, lng: -70.6693 },
  "Shanghai, China": { lat: 31.2304, lng: 121.4737 },
  "Stockholm, Sweden": { lat: 59.3293, lng: 18.0686 },
  "Toronto, Canada": { lat: 43.6532, lng: -79.3832 },
  "Tunis, Tunisia": { lat: 36.8065, lng: 10.1815 },

  // Country centroids (fallback)
  "USA": { lat: 39.5, lng: -98.35 },
  "Canada": { lat: 56.1304, lng: -106.3468 },
  "UK": { lat: 55.3781, lng: -3.436 },
  "Germany": { lat: 51.1657, lng: 10.4515 },
  "Netherlands": { lat: 52.1326, lng: 5.2913 },
  "India": { lat: 20.5937, lng: 78.9629 },
  "Pakistan": { lat: 30.3753, lng: 69.3451 },
  "UAE": { lat: 23.4241, lng: 53.8478 },
  "Australia": { lat: -25.2744, lng: 133.7751 },
  "Japan": { lat: 36.2048, lng: 138.2529 },
  "China": { lat: 35.8617, lng: 104.1954 },
  "France": { lat: 46.6034, lng: 1.8883 },
  "Spain": { lat: 40.4637, lng: -3.7492 },
  "Italy": { lat: 41.8719, lng: 12.5674 },
  "Brazil": { lat: -14.235, lng: -51.9253 },
  "Mexico": { lat: 23.6345, lng: -102.5528 },
  "Russia": { lat: 61.524, lng: 105.3188 },
  "South Africa": { lat: -30.5595, lng: 22.9375 },

  // Unknown fallback
  "Unknown": { lat: 0, lng: 0 },
};

export default countryCoords;
