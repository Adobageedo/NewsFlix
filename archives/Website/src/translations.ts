import { Language } from './types';

interface Translations {
  [key: string]: {
    categories: {
      TopArticles: string;
      Politics: string;
      Sports: string;
      Technology: string;
      Entertainment: string;
      Business: string;
    };
    search: {
      placeholder: string;
      results: string;
      noResults: string;
      foundResults: string;
      searching: string;
    };
    common: {
      loading: string;
      backToArticles: string;
      similarArticles: string;
    };
    article?: {
      listenToArticle: string;
      generatingAudio: string;
      translate: string;
      translating: string;
    };
    notFound?: {
      title: string;
      description: string;
      backHome: string;
      goBack: string;
      searchPrompt: string;
      search: string;
      reportPrompt: string;
      reportLink: string;
    };
  };
}

export const translations: Translations = {
  'en-us': {
    categories: {
      TopArticles: 'Top Articles',
      Politics: 'Politics',
      Sports: 'Sports',
      Technology: 'Technology',
      Entertainment: 'Entertainment',
      Business: 'Business'
    },
    search: {
      placeholder: 'Search articles...',
      results: 'Search results for:',
      noResults: 'No articles found for your search',
      foundResults: 'Found',
      searching: 'Searching articles...'
    },
    common: {
      loading: 'Loading articles...',
      backToArticles: 'Back to articles',
      similarArticles: 'Similar Articles'
    },
    article: {
      listenToArticle: 'Listen to Article',
      generatingAudio: 'Generating audio...',
      translate: 'Translate to English',
      translating: 'Translating...'
    },
    notFound: {
      title: 'Page Not Found',
      description: 'Oops! The page you\'re looking for seems to have vanished into the digital void.',
      backHome: 'Back to Homepage',
      goBack: 'Go Back',
      searchPrompt: 'Looking for something specific?',
      search: 'Search',
      reportPrompt: 'Found a broken link?',
      reportLink: 'Let us know'
    }
  },
  'en-gb': {
    categories: {
      TopArticles: 'Top Articles',
      Politics: 'Politics',
      Sports: 'Sports',
      Technology: 'Technology',
      Entertainment: 'Entertainment',
      Business: 'Business'
    },
    search: {
      placeholder: 'Search articles...',
      results: 'Search results for:',
      noResults: 'No articles found for your search',
      foundResults: 'Found',
      searching: 'Searching articles...'
    },
    common: {
      loading: 'Loading articles...',
      backToArticles: 'Back to articles',
      similarArticles: 'Similar Articles'
    },
    article: {
      listenToArticle: 'Listen to Article',
      generatingAudio: 'Generating audio...',
      translate: 'Translate to English',
      translating: 'Translating...'
    },
    notFound: {
      title: 'Page Not Found',
      description: 'Oops! The page you\'re looking for seems to have vanished into the digital void.',
      backHome: 'Back to Homepage',
      goBack: 'Go Back',
      searchPrompt: 'Looking for something specific?',
      search: 'Search',
      reportPrompt: 'Found a broken link?',
      reportLink: 'Let us know'
    }
  },
  'fr-fr': {
    categories: {
      TopArticles: 'Articles Principaux',
      Politics: 'Politique',
      Sports: 'Sports',
      Technology: 'Technologie',
      Entertainment: 'Divertissement',
      Business: 'Économie'
    },
    search: {
      placeholder: 'Rechercher des articles...',
      results: 'Résultats de recherche pour :',
      noResults: 'Aucun article trouvé pour votre recherche',
      foundResults: 'Trouvé',
      searching: 'Recherche d\'articles...'
    },
    common: {
      loading: 'Chargement des articles...',
      backToArticles: 'Retour aux articles',
      similarArticles: 'Articles Similaires'
    },
    article: {
      listenToArticle: 'Écouter l\'article',
      generatingAudio: 'Génération de l\'audio...',
      translate: 'Traduire en français',
      translating: 'Traduction en cours...'
    },
    notFound: {
      title: 'Page Non Trouvée',
      description: 'Oups ! La page que vous recherchez semble avoir disparu dans le néant numérique.',
      backHome: 'Retour à l\'Accueil',
      goBack: 'Retour',
      searchPrompt: 'Vous cherchez quelque chose en particulier ?',
      search: 'Rechercher',
      reportPrompt: 'Vous avez trouvé un lien cassé ?',
      reportLink: 'Dites-le nous'
    }
  },
  'es-es': {
    categories: {
      TopArticles: 'Artículos Principales',
      Politics: 'Política',
      Sports: 'Deportes',
      Technology: 'Tecnología',
      Entertainment: 'Entretenimiento',
      Business: 'Negocios'
    },
    search: {
      placeholder: 'Buscar artículos...',
      results: 'Resultados de búsqueda para:',
      noResults: 'No se encontraron artículos para tu búsqueda',
      foundResults: 'Encontrado',
      searching: 'Buscando artículos...'
    },
    common: {
      loading: 'Cargando artículos...',
      backToArticles: 'Volver a los artículos',
      similarArticles: 'Artículos Similares'
    },
    article: {
      listenToArticle: 'Escuchar artículo',
      generatingAudio: 'Generando audio...',
      translate: 'Traducir al español',
      translating: 'Traduciendo...'
    },
    notFound: {
      title: 'Página No Encontrada',
      description: '¡Ups! La página que buscas parece haber desaparecido en el vacío digital.',
      backHome: 'Volver al Inicio',
      goBack: 'Volver',
      searchPrompt: '¿Buscas algo específico?',
      search: 'Buscar',
      reportPrompt: '¿Encontraste un enlace roto?',
      reportLink: 'Háganoslo saber'
    }
  },
  'de-de': {
    categories: {
      TopArticles: 'Top-Artikel',
      Politics: 'Politik',
      Sports: 'Sport',
      Technology: 'Technologie',
      Entertainment: 'Unterhaltung',
      Business: 'Wirtschaft'
    },
    search: {
      placeholder: 'Artikel suchen...',
      results: 'Suchergebnisse für:',
      noResults: 'Keine Artikel für Ihre Suche gefunden',
      foundResults: 'Gefunden',
      searching: 'Suche nach Artikeln...'
    },
    common: {
      loading: 'Artikel werden geladen...',
      backToArticles: 'Zurück zu den Artikeln',
      similarArticles: 'Ähnliche Artikel'
    },
    article: {
      listenToArticle: 'Artikel anhören',
      generatingAudio: 'Audio wird generiert...',
      translate: 'Auf Deutsch übersetzen',
      translating: 'Übersetzung läuft...'
    },
    notFound: {
      title: 'Seite Nicht Gefunden',
      description: 'Ups! Die gesuchte Seite scheint im digitalen Nichts verschwunden zu sein.',
      backHome: 'Zurück zur Startseite',
      goBack: 'Zurück',
      searchPrompt: 'Suchen Sie etwas Bestimmtes?',
      search: 'Suchen',
      reportPrompt: 'Einen defekten Link gefunden?',
      reportLink: 'Lassen Sie es uns wissen'
    }
  },
  'it-it': {
    categories: {
      TopArticles: 'Articoli Principali',
      Politics: 'Politica',
      Sports: 'Sport',
      Technology: 'Tecnologia',
      Entertainment: 'Intrattenimento',
      Business: 'Economia'
    },
    search: {
      placeholder: 'Cerca articoli...',
      results: 'Risultati della ricerca per:',
      noResults: 'Nessun articolo trovato per la tua ricerca',
      foundResults: 'Trovato',
      searching: 'Ricerca articoli...'
    },
    common: {
      loading: 'Caricamento articoli...',
      backToArticles: 'Torna agli articoli',
      similarArticles: 'Articoli Simili'
    },
    article: {
      listenToArticle: 'Ascolta l\'articolo',
      generatingAudio: 'Generazione audio...',
      translate: 'Traduci in italiano',
      translating: 'Traduzione in corso...'
    },
    notFound: {
      title: 'Pagina Non Trovata',
      description: 'Ops! La pagina che stai cercando sembra essere svanita nel vuoto digitale.',
      backHome: 'Torna alla Home',
      goBack: 'Indietro',
      searchPrompt: 'Cerchi qualcosa di specifico?',
      search: 'Cerca',
      reportPrompt: 'Hai trovato un link non funzionante?',
      reportLink: 'Faccelo sapere'
    }
  },
  'en-ie': {
    categories: {
      TopArticles: 'Top Articles',
      Politics: 'Politics',
      Sports: 'Sports',
      Technology: 'Technology',
      Entertainment: 'Entertainment',
      Business: 'Business'
    },
    search: {
      placeholder: 'Search articles...',
      results: 'Search results for:',
      noResults: 'No articles found for your search',
      foundResults: 'Found',
      searching: 'Searching articles...'
    },
    common: {
      loading: 'Loading articles...',
      backToArticles: 'Back to articles',
      similarArticles: 'Similar Articles'
    },
    article: {
      listenToArticle: 'Listen to Article',
      generatingAudio: 'Generating audio...',
      translate: 'Translate to English',
      translating: 'Translating...'
    },
    notFound: {
      title: 'Page Not Found',
      description: 'Oops! The page you\'re looking for seems to have vanished into the digital void.',
      backHome: 'Back to Homepage',
      goBack: 'Go Back',
      searchPrompt: 'Looking for something specific?',
      search: 'Search',
      reportPrompt: 'Found a broken link?',
      reportLink: 'Let us know'
    }
  },
  'be-be': {
    categories: {
      TopArticles: 'Articles Principaux',
      Politics: 'Politique',
      Sports: 'Sports',
      Technology: 'Technologie',
      Entertainment: 'Divertissement',
      Business: 'Économie'
    },
    search: {
      placeholder: 'Rechercher des articles...',
      results: 'Résultats de recherche pour :',
      noResults: 'Aucun article trouvé pour votre recherche',
      foundResults: 'Trouvé',
      searching: 'Recherche d\'articles...'
    },
    common: {
      loading: 'Chargement des articles...',
      backToArticles: 'Retour aux articles',
      similarArticles: 'Articles Similaires'
    },
    article: {
      listenToArticle: 'Écouter l\'article',
      generatingAudio: 'Génération de l\'audio...',
      translate: 'Traduire en français',
      translating: 'Traduction en cours...'
    },
    notFound: {
      title: 'Page Non Trouvée',
      description: 'Oups ! La page que vous recherchez semble avoir disparu dans le néant numérique.',
      backHome: 'Retour à l\'Accueil',
      goBack: 'Retour',
      searchPrompt: 'Vous cherchez quelque chose en particulier ?',
      search: 'Rechercher',
      reportPrompt: 'Vous avez trouvé un lien cassé ?',
      reportLink: 'Dites-le nous'
    }
  }
};