import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home, Search, RefreshCw } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { translations } from './translations';

function NotFoundPage() {
  const navigate = useNavigate();
  const savedFilters = localStorage.getItem('newsFilters');
  const { language } = savedFilters ? JSON.parse(savedFilters) : { language: 'fr-fr' };
  const t = translations[language];

  return (
    <>
      <Helmet>
        <title>404 - Page Not Found | NewsFlix</title>
        <meta name="description" content="The page you're looking for cannot be found." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <div className="text-center">
          <div className="relative">
            <h1 className="text-9xl font-extrabold text-gray-900 tracking-widest">404</h1>
            <div className="absolute -bottom-4 left-0 right-0">
              <div className="h-2 w-full bg-gradient-to-r from-blue-600 to-blue-800 rounded-full"></div>
            </div>
          </div>

          <h2 className="mt-8 text-3xl font-bold text-gray-900">
            {t.notFound?.title || "Page Not Found"}
          </h2>
          
          <p className="mt-4 text-lg text-gray-600 max-w-md mx-auto">
            {t.notFound?.description || "Oops! The page you're looking for seems to have vanished into the digital void."}
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/"
              className="inline-flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Home className="w-5 h-5 mr-2" />
              {t.notFound?.backHome || "Back to Homepage"}
            </Link>

            <button
              onClick={() => navigate(-1)}
              className="inline-flex items-center px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <RefreshCw className="w-5 h-5 mr-2" />
              {t.notFound?.goBack || "Go Back"}
            </button>
          </div>

          <div className="mt-12">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              {t.notFound?.searchPrompt || "Looking for something specific?"}
            </h3>
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                const searchInput = e.currentTarget.querySelector('input');
                if (searchInput && searchInput.value.trim()) {
                  navigate(`/search?q=${encodeURIComponent(searchInput.value)}&lang=${language}`);
                }
              }}
              className="max-w-md mx-auto"
            >
              <div className="relative">
                <input
                  type="text"
                  placeholder={t.search.placeholder}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 transform -translate-y-1/2 px-4 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                >
                  {t.notFound?.search || "Search"}
                </button>
              </div>
            </form>
          </div>

          <div className="mt-12 text-sm text-gray-500">
            <p>
              {t.notFound?.reportPrompt || "Found a broken link?"}{' '}
              <a
                href="mailto:support@newsflix.fr"
                className="text-blue-600 hover:text-blue-800"
              >
                {t.notFound?.reportLink || "Let us know"}
              </a>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

export default NotFoundPage;