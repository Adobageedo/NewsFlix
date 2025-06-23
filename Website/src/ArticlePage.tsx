import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Volume2, Loader, Globe } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { translations } from './translations';

interface SimilarArticle {
  id_article: number;
  Titre: string;
  Journal: string;
  Date: string;
}

interface Article {
  Titre: string;
  Journal: string;
  Date: string;
  URLImage: string;
  FullArticle: string;
  Contenu: string;
  SimilarArticles: SimilarArticle[];
  Langue?: string;
}

interface DetailedArticle {
  id_article: number;
  Journal: string;
  Titre: string;
  Date: string;
  Contenu: string;
  URLImage: string;
  FullArticle: string;
  Langue: string;
  Titre_id_article1: string;
  Journal_id_article1: string;
  Titre_id_article2: string;
  Journal_id_article2: string;
  Titre_id_article3: string;
  Journal_id_article3: string;
  Titre_id_article4: string;
  Journal_id_article4: string;
  Titre_id_article5: string;
  Journal_id_article5: string;
  id_article1: number;
  id_article2: number;
  id_article3: number;
  id_article4: number;
  id_article5: number;
}

interface TranslationResponse {
  status: 'cached' | 'success';
  title: string;
  translation: string;
  error?: string;
}

function ArticlePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { id, title } = useParams();
  const [currentArticle, setCurrentArticle] = useState<DetailedArticle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translatedContent, setTranslatedContent] = useState<{
    title: string;
    content: string;
  } | null>(null);
  const [currentLanguage, setCurrentLanguage] = useState('');

  const savedFilters = localStorage.getItem('newsFilters');
  const { language } = savedFilters ? JSON.parse(savedFilters) : { language: 'fr-fr' };
  const t = translations[language];

  // Reset translation when language changes
  useEffect(() => {
    if (currentLanguage !== language) {
      setCurrentLanguage(language);
      setTranslatedContent(null);
      setTranslationError(null);
    }
  }, [language, currentLanguage]);

  const fetchArticleDetails = async (articleId: number) => {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setLoading(true);
      const response = await fetch(
        `https://newsflix.fr/api/fetch_article.php?action=getArticle&id_article=${articleId}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const data = await response.json();
      setCurrentArticle(data);
      
      const urlTitle = data.Titre
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (title !== urlTitle) {
        navigate(`/article/${articleId}/${urlTitle}`, { replace: true, state: { article: data } });
      }
      
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch article details');
    } finally {
      setLoading(false);
    }
  };

  const handleTranslate = async () => {
    console.log("try to translate")
    const article = currentArticle || location.state?.article;
      console.log(article.id_article)

    if (!article) return;

    setTranslating(true);
    setTranslationError(null);
    const requestBody = {
        id_article: article.id_article,
        old_language: article.Langue.slice(0, 2),
        new_language: language.slice(0, 2),
        fullarticle: article.FullArticle,
        title: article.Titre
    };

    try {
      const response = await fetch("https://newsflix.fr/api/translate_article.php", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          id_article: article.id_article,
          old_language: article.Langue.slice(0, 2),
          new_language: language.slice(0, 2),
          fullarticle: article.FullArticle,
          title: article.Titre
        })
      });


      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const data: TranslationResponse = await response.json();
      console.log(data)
      if (data.error) {
        throw new Error(data.error);
      }

      setTranslatedContent({
        title: data.title,
        content: data.translation
      });
    } catch (err) {
      setTranslationError('Translation failed. Please try again later.');
      console.error('Translation error:', err);
    } finally {
      setTranslating(false);
    }
  };

  const handleGenerateAudio = async () => {
    const article = currentArticle || location.state?.article;
    if (!article) return;

    setAudioLoading(true);
    setAudioError(null);
    setAudioUrl(null);

    try {
      const articleId = currentArticle?.id_article || id;
      const articleContent = currentArticle?.FullArticle || article.Contenu || article.FullArticle;
      
      const response = await fetch('https://newsflix.fr/api/fetch_audio.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id_article: articleId,
          text: articleContent
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const data = await response.json();
      if (data.error) {
        throw new Error(data.error);
      }

      if (data.audioUrl) {
        setAudioUrl(data.audioUrl);
      } else {
        throw new Error('No audio URL returned from the server');
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Failed to generate audio');
      console.error('Audio generation error:', err);
    } finally {
      setAudioLoading(false);
    }
  };

  useEffect(() => {
    if (location.state?.articleId) {
      fetchArticleDetails(location.state.articleId);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.state]);

  // Listen for filter changes
  useEffect(() => {
    const handleFiltersChanged = (event: CustomEvent) => {
      const newFilters = event.detail;
      if (newFilters.language !== currentLanguage) {
        setCurrentLanguage(newFilters.language);
        setTranslatedContent(null);
        setTranslationError(null);
      }
    };

    window.addEventListener('filtersChanged', handleFiltersChanged as EventListener);
    return () => {
      window.removeEventListener('filtersChanged', handleFiltersChanged as EventListener);
    };
  }, [currentLanguage]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-xl text-gray-600">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-xl text-red-600">{error}</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 inline-flex items-center text-blue-600 hover:text-blue-800"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t.common.backToArticles}
        </button>
      </div>
    );
  }

  if (!currentArticle && !location.state?.article) {
    return (
      <div className="text-center py-12">
        <p className="text-xl text-gray-600">Article not found</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 inline-flex items-center text-blue-600 hover:text-blue-800"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t.common.backToArticles}
        </button>
      </div>
    );
  }

  const article = currentArticle || location.state?.article;
  const similarArticles = currentArticle ? [
    { id_article: currentArticle.id_article1, Titre: currentArticle.Titre_id_article1, Journal: currentArticle.Journal_id_article1 },
    { id_article: currentArticle.id_article2, Titre: currentArticle.Titre_id_article2, Journal: currentArticle.Journal_id_article2 },
    { id_article: currentArticle.id_article3, Titre: currentArticle.Titre_id_article3, Journal: currentArticle.Journal_id_article3 },
    { id_article: currentArticle.id_article4, Titre: currentArticle.Titre_id_article4, Journal: currentArticle.Journal_id_article4 },
    { id_article: currentArticle.id_article5, Titre: currentArticle.Titre_id_article5, Journal: currentArticle.Journal_id_article5 }
  ] : article?.SimilarArticles;

  const showTranslateButton = article.Langue && article.Langue.slice(0, 2) !== language.slice(0, 2);

  return (
    <>
      <Helmet>
        <title>{translatedContent?.title || article?.Titre} - NewsFlix</title>
        <meta name="description" content={article?.Contenu?.substring(0, 155) + '...'} />
        <meta name="keywords" content={`news, ${article?.Journal}, ${article?.Titre.split(' ').join(', ')}`} />
        <meta property="og:title" content={`${translatedContent?.title || article?.Titre} - NewsFlix`} />
        <meta property="og:description" content={article?.Contenu?.substring(0, 155) + '...'} />
        <meta property="og:image" content={article?.URLImage} />
        <meta property="og:type" content="article" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={translatedContent?.title || article?.Titre} />
        <meta name="twitter:description" content={article?.Contenu?.substring(0, 155) + '...'} />
        <meta name="twitter:image" content={article?.URLImage} />
        <meta property="article:published_time" content={article?.Date} />
        <meta property="article:author" content={article?.Journal} />
      </Helmet>
      <div className="max-w-4xl mx-auto">
        <button
          onClick={() => navigate('/')}
          className="mb-6 inline-flex items-center text-gray-600 hover:text-gray-800 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          {t.common.backToArticles}
        </button>

        <article className="bg-white rounded-lg shadow-lg overflow-hidden">
          <img
            src={article.URLImage}
            alt={translatedContent?.title || article.Titre}
            className="w-full h-72 object-cover"
            onError={(e) => {
              e.currentTarget.src = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop';
            }}
          />
          
          <div className="p-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-4">
              {translatedContent?.title || article.Titre}
            </h1>
            
            <div className="flex items-center justify-between text-sm text-gray-500 mb-4">
              <div className="flex items-center">
                <span className="font-medium">{article.Journal}</span>
                <span className="mx-2">•</span>
                <time>{new Date(article.Date).toLocaleDateString(language)}</time>
              </div>
              
              {showTranslateButton && (
                <button
                  onClick={handleTranslate}
                  disabled={translating}
                  aria-label={`Translate article to ${language}`}
                  className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors ml-4"
                >
                  {translating ? (
                    <>
                      <Loader className="w-5 h-5 mr-2 animate-spin" />
                      {t.article?.translating || "Translating..."}
                    </>
                  ) : (
                    <>
                      <Globe className="w-5 h-5 mr-2" />
                      {t.article?.translate || `Translate to ${language}`}
                    </>
                  )}
                </button>
              )}
            </div>

            {translationError && (
              <div className="mb-4 p-4 bg-red-50 text-red-600 rounded-lg">
                {translationError}
              </div>
            )}
            
            <div className="mb-8">
              <button
                onClick={handleGenerateAudio}
                disabled={audioLoading}
                className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                {audioLoading ? (
                  <>
                    <Loader className="w-5 h-5 mr-2 animate-spin" />
                    {t.article?.generatingAudio || "Generating audio..."}
                  </>
                ) : (
                  <>
                    <Volume2 className="w-5 h-5 mr-2" />
                    {t.article?.listenToArticle || "Listen to Article"}
                  </>
                )}
              </button>
              
              {audioError && (
                <p className="mt-2 text-red-600 text-sm">{audioError}</p>
              )}
              
              {audioUrl && (
                <div className="mt-4">
                  <audio 
                    controls 
                    className="w-full" 
                    src={audioUrl}
                    id="audioPlayer"
                  >
                    Your browser does not support the audio element.
                  </audio>
                </div>
              )}
            </div>
            
            <div className="prose max-w-none">
              <p className="text-gray-700 whitespace-pre-line leading-relaxed">
                {translatedContent?.content || (currentArticle ? currentArticle.FullArticle : article.Contenu)}
              </p>
            </div>
          </div>
        </article>

        {similarArticles && similarArticles.length > 0 && (
          <div className="mt-8">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{t.common.similarArticles}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {similarArticles.map((similar) => (
                <button
                  key={similar.id_article}
                  onClick={() => fetchArticleDetails(similar.id_article)}
                  className="p-4 bg-white rounded-lg shadow hover:shadow-md transition-shadow text-left w-full"
                >
                  <h3 className="font-medium text-gray-900 mb-2">
                    {similar.Titre}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {similar.Journal}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default ArticlePage;