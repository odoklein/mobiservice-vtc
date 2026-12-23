// Brand constants
export const BRAND = {
  name: 'MobiService VTC',
  tagline: "L'Excellence du Transport Privé avec Chauffeur",
  description: 'Pour tous vos déplacements professionnels et/ou personnels, votre chauffeur privé en Haute-Savoie saura vous accompagner en répondant à vos attentes.',
};

// Haute-Savoie (74) – centre pour prioriser les résultats d’autocomplete
export const HAUTE_SAVOIE_AUTOCOMPLETE_BIAS = {
  center: { lat: 45.8992, lng: 6.1294 } as { lat: number; lng: number }, // Annecy
  radius: 150_000, // 150 km pour couvrir Haute-Savoie + départements limitrophes (Jura, Ain, Isère…)
};

// VTC Depot Location - Point de départ pour tous les calculs de tarification
export const VTC_DEPOT = {
  address: '4 rue des artisans, 74300 Cluses',
  // Position exacte du n° 4 (Base Adresse Nationale / IGN, identique chez Mapbox)
  lat: 46.064363,
  lng: 6.563207,
  city: 'Cluses',
  postalCode: '74300',
  country: 'France',
};

// Driver info
export const DRIVER = {
  name: 'Patrice',
  email: process.env.DRIVER_EMAIL || 'contact@mobiservice-vtc.fr',
  age: 55,
  city: 'Haute-Savoie',
  experience: '15+ ans d\'expérience',
  bio: 'Chauffeur professionnel avec plus de 15 ans d\'expérience dans le transport de personnes. Discrétion, ponctualité et confort sont mes maîtres-mots.',
};

// Boîtes qui reçoivent les demandes clients. DRIVER_EMAIL peut contenir plusieurs
// adresses séparées par des virgules ; la boîte de secours est toujours ajoutée.
export const DRIVER_BACKUP_EMAIL =
  process.env.DRIVER_BACKUP_EMAIL || 'contact.mobiservice.vtc@gmail.com';
export const DRIVER_RECIPIENTS: string[] = Array.from(
  new Set(
    [...(DRIVER.email || '').split(','), DRIVER_BACKUP_EMAIL]
      .map((e) => e.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean)
  )
);

// Core values
export const VALUES = [
  {
    title: 'Sérénité',
    description: 'Nous mettons un point d\'honneur à vous offrir une expérience irréprochable. Un trajet en toute tranquillité, sans stress ni imprévu.',
    icon: '🧘',
  },
  {
    title: 'Confidentialité',
    description: 'Dans l\'éthique du respect et de la confidentialité, nous nous engageons à préserver la vie privée et les conversations de notre clientèle.',
    icon: '🔒',
  },
  {
    title: 'Écologie',
    description: 'Véhicule premium, 100% électrique (zéro émission) pour réduire notre empreinte carbone au maximum en préservant notre environnement par un transport éco-responsable.',
    icon: '🌱',
  },
  {
    title: 'Expérience',
    description: 'Plus de 15 années d\'expertise et d’écoute au service de votre confort pour une réelle expérience à voyager en toute sérénité.',
    icon: '⭐',
  },
];

// Service types
export const SERVICES = [
  {
    id: 'transfer',
    name: 'Transfert Aller Simple (A/S) et Aller Retour (A/R)',
    description: 'Transfert direct de votre point de départ à votre destination',
    icon: '🚗',
    priceInfo: 'Estimation en ligne',
    illustration: '/90 (2).jpg',
  },
  {
    id: 'hourly',
    name: 'Transfert Forfaitaire',
    description: 'Chauffeur à disposition de 30 minutes à 8 heures (paliers de 30 min). Forfaits de ½ H à 8H disponibles. Retour uniquement le même jour.',
    icon: '⏰',
    priceInfo: 'Demandez votre réservation',
    illustration: '/Gemini_Generated_Image_aimpniaimpniaimp.png',
  },
];


// Contact info
export const CONTACT = {
  phone: '+33 (0)6 07 72 50 07',
  email: 'contact@mobiservice-vtc.fr',
  whatsapp: '+33607725007',
  address: 'Haute-Savoie, France',
  depotOnly: '4 rue des artisans, 74300 Cluses',
};

// Vehicle info
export const VEHICLE = {
  make: 'Mercedes-Benz',
  model: 'Classe E Hybride',
  year: 2023,
  color: 'Noir',
  seats: 4,
  luggage: 3,
  features: [
    'Climatisation automatique',
    'Sièges cuir chauffants',
    'WiFi à bord',
    'Bouteilles d\'eau offertes',
    'Chargeurs USB',
    'Système audio premium',
  ],
};

// Navigation menu items
export const NAV_ITEMS = [
  { label: 'Accueil', href: '/' },
  { label: 'Services', href: '/services' },
  { label: 'Tarifs', href: '/tarifs' },
  { label: 'Contact', href: '/contact' },
];

// Popular departure locations (Haute-Savoie area)
export const POPULAR_LOCATIONS = [
  {
    name: 'Aéroport de Genève',
    address: 'Aéroport de Genève, Route de l\'Aéroport 21, 1215 Le Grand-Saconnex, Suisse',
    lat: 46.2380,
    lng: 6.1090,
    category: 'airport',
    icon: '✈️',
    isAirport: true,
  },
  {
    name: 'Aéroport Lyon Saint-Exupéry',
    address: 'Aéroport Lyon Saint-Exupéry, 69125 Colombier-Saugnieu, France',
    lat: 45.7256,
    lng: 5.0811,
    category: 'airport',
    icon: '✈️',
    isAirport: true,
  },
  {
    name: 'Gare d\'Annecy',
    address: 'Place de la Gare, 74000 Annecy, France',
    lat: 45.9023,
    lng: 6.1219,
    category: 'train',
    icon: '🚂',
  },
  {
    name: 'Gare de Genève-Cornavin',
    address: 'Place de Cornavin, 1201 Genève, Suisse',
    lat: 46.2104,
    lng: 6.1424,
    category: 'train',
    icon: '🚂',
  },
  {
    name: 'Gare de Cluses',
    address: 'Place de la Gare, 74300 Cluses, France',
    lat: 46.0601,
    lng: 6.5772,
    category: 'train',
    icon: '🚂',
  },
  {
    name: 'Chamonix-Mont-Blanc',
    address: 'Chamonix-Mont-Blanc, 74400, France',
    lat: 45.9237,
    lng: 6.8694,
    category: 'landmark',
    icon: '🏔️',
  },
  {
    name: 'Megève',
    address: 'Megève, 74120, France',
    lat: 45.8567,
    lng: 6.6175,
    category: 'landmark',
    icon: '⛷️',
  },
  {
    name: 'La Clusaz',
    address: 'La Clusaz, 74220, France',
    lat: 45.9044,
    lng: 6.4242,
    category: 'landmark',
    icon: '⛷️',
  },
];

/** Statuts d'une demande qui attend une réponse de Patrice (« À approuver » dans l'admin). */
export const AWAITING_APPROVAL_STATUSES = ['verified', 'quote_pending', 'quote_sent', 'quote_modified'];
