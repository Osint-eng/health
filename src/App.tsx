import React, { useState, useEffect } from 'react';
import { Conversation, DocumentSource, Language, UserPreferences, UserProfile } from './types';
import { DEFAULT_USER, DEMO_PERSONAS } from './data/demoPersonas';
import { api } from './services/api';
import { AppHeader } from './components/AppHeader';
import { EmergencyHelpBanner } from './components/EmergencyHelpBanner';
import { Navigation, NavTab } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { AskPage } from './pages/AskPage';
import { LibraryPage } from './pages/LibraryPage';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { UrgentHelpPage } from './pages/UrgentHelpPage';
import { AdminPage } from './pages/AdminPage';
import { WelcomePage } from './pages/WelcomePage';
import { OnboardingModal } from './components/OnboardingModal';
import { AuthModal } from './components/AuthModal';

const USER_PROFILE_KEY = 'arogya_user_profile';
const GUEST_ENTERED_KEY = 'arogya_guest_entered';
const LANGUAGE_STORAGE_KEY = 'arogya_language';
const ACTIVE_CONVERSATION_KEY = 'arogya_active_conversation_id';

function persistActiveConversationId(conv: Conversation | null) {
  try {
    if (conv?.id) {
      localStorage.setItem(ACTIVE_CONVERSATION_KEY, conv.id);
    } else {
      localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
    }
  } catch {}
}

function deduplicateAndSortConversations(list: Conversation[]): Conversation[] {
  const byId = new Map<string, Conversation>();
  for (const item of list) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );
}

function hasEnteredAppBefore(): boolean {
  try {
    return Boolean(
      localStorage.getItem(USER_PROFILE_KEY) ||
      localStorage.getItem(GUEST_ENTERED_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'te') return saved;
  } catch {}
  return 'en';
}

export default function App() {
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !hasEnteredAppBefore());
  const [currentTab, setCurrentTab] = useState<NavTab>('home');
  const [language, setLanguage] = useState<Language>(() => getInitialLanguage());
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(USER_PROFILE_KEY);
      if (saved) return JSON.parse(saved);
      if (localStorage.getItem(GUEST_ENTERED_KEY) === 'true') {
        return DEMO_PERSONAS.find((p) => p.id === 'user_guest') || DEFAULT_USER;
      }
      return DEMO_PERSONAS.find((p) => p.id === 'user_guest') || DEFAULT_USER;
    } catch {
      return DEFAULT_USER;
    }
  });

  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    language: getInitialLanguage(),
    playback_speed: 1.0,
    text_size: 'normal',
    save_history: true,
    retain_audio: false,
    contribute_recordings: false,
  }));

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversation, setCurrentConversation] = useState<Conversation | null>(null);

  // Initial query / auto-voice flag for transitioning to AskPage
  const [initialAskQuery, setInitialAskQuery] = useState('');
  const [autoRecordVoice, setAutoRecordVoice] = useState(false);

  // Modal triggers
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'personas' | 'profile'>('personas');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => api.hasAdminToken());

  // Initialize app state without blocking Guest entry
  useEffect(() => {
    loadInitialData();
  }, []);

  // Keep document lang attribute synced with selected language
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Sync /welcome route based on entry state (skip /welcome if already logged in or entered as guest)
  useEffect(() => {
    const syncRoute = () => {
      if (showWelcome) {
        if (window.location.pathname !== '/welcome') {
          window.history.replaceState(null, '', '/welcome');
        }
      } else if (window.location.pathname === '/welcome') {
        window.history.replaceState(null, '', '/');
      }
    };
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, [showWelcome]);

  // Apply user medical readability text size preference to root rem scale
  useEffect(() => {
    const rootFontSize =
      preferences.text_size === 'extra_large'
        ? '18px'
        : preferences.text_size === 'large'
        ? '17px'
        : '16px';
    document.documentElement.style.fontSize = rootFontSize;
  }, [preferences.text_size]);

  const loadInitialData = async () => {
    try {
      const me = await api.getMe();
      if (me.preferences) {
        let savedLang: Language | null = null;
        try {
          const raw = localStorage.getItem(LANGUAGE_STORAGE_KEY);
          if (raw === 'en' || raw === 'te') savedLang = raw;
        } catch {}
        const resolvedLang = savedLang || me.preferences.language;
        setPreferences({ ...me.preferences, language: resolvedLang });
        setLanguage(resolvedLang);
      }
      const convList = await api.getConversations();
      const nonEmptyConvs = deduplicateAndSortConversations(
        convList.filter((c) => c.messages.length > 0)
      );
      setConversations(nonEmptyConvs);

      let savedConvId: string | null = null;
      try {
        savedConvId = localStorage.getItem(ACTIVE_CONVERSATION_KEY);
      } catch {}

      const restored =
        (savedConvId ? nonEmptyConvs.find((c) => c.id === savedConvId) : undefined) ||
        nonEmptyConvs[0] ||
        null;

      setCurrentConversation((prev) => {
        if (prev) return prev;
        persistActiveConversationId(restored);
        return restored;
      });
    } catch (err) {
      console.warn('Initial load fallback:', err);
    }
  };

  const handleLanguageChange = (newLang: Language) => {
    setLanguage(newLang);
    setPreferences((prev) => ({ ...prev, language: newLang }));
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, newLang);
    } catch {}
    api.updatePreferences({ language: newLang }).catch(console.error);
  };

  const handleNewConversation = async (title?: string) => {
    setInitialAskQuery('');
    setAutoRecordVoice(false);
    setCurrentTab('ask');

    if (!title) {
      setCurrentConversation(null);
      persistActiveConversationId(null);
      return;
    }

    try {
      const conv = await api.createConversation(title, 'general', language);
      setConversations((prev) => deduplicateAndSortConversations([conv, ...prev]));
      setCurrentConversation(conv);
      persistActiveConversationId(conv);
    } catch (err) {
      console.error(err);
    }
  };

  const handleStartVoice = () => {
    setInitialAskQuery('');
    setAutoRecordVoice(true);
    setCurrentTab('ask');
  };

  const handleStartText = () => {
    setInitialAskQuery('');
    setAutoRecordVoice(false);
    setCurrentTab('ask');
  };

  const handleSelectTopic = (topic: string, sampleQuery?: string) => {
    setInitialAskQuery(sampleQuery || '');
    setAutoRecordVoice(false);
    setCurrentTab('ask');
  };

  const handleAskAboutArticle = (article: DocumentSource) => {
    const prompt =
      language === 'te'
        ? `${article.title} ఆధారంగా ముఖ్య నిబంధనలు మరియు ప్రయోజనాలను వివరించండి.`
        : `Based on ${article.title}, explain the key guidelines and benefits.`;
    setInitialAskQuery(prompt);
    setAutoRecordVoice(false);
    setCurrentTab('ask');
  };

  const handleOpenConversation = async (conv: Conversation) => {
    setCurrentConversation(conv);
    persistActiveConversationId(conv);
    setInitialAskQuery('');
    setAutoRecordVoice(false);
    setCurrentTab('ask');
    try {
      const fresh = await api.getConversation(conv.id);
      setCurrentConversation((prev) => (prev?.id === fresh.id ? fresh : prev));
      setConversations((prev) => deduplicateAndSortConversations([fresh, ...prev]));
    } catch {
      // Keep the selected conversation snapshot if background refresh fails
    }
  };

  const handleSelectPersona = (persona: UserProfile) => {
    setCurrentUser(persona);
    setLanguage(persona.preferred_language);
    setPreferences((prev) => ({ ...prev, language: persona.preferred_language }));
    try {
      localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(persona));
      localStorage.setItem(LANGUAGE_STORAGE_KEY, persona.preferred_language);
    } catch {}
    if (showWelcome) {
      setShowWelcome(false);
      setCurrentTab('home');
    }
  };

  const handleContinueAsGuest = () => {
    const guestProfile = DEMO_PERSONAS.find((p) => p.id === 'user_guest') || DEFAULT_USER;
    setCurrentUser({ ...guestProfile, preferred_language: language });
    try {
      localStorage.setItem(GUEST_ENTERED_KEY, 'true');
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {}
    setShowWelcome(false);
    setCurrentTab('home');
  };

  const handleResetDemoData = async () => {
    try {
      await api.resetDemoData();
      const convList = deduplicateAndSortConversations(await api.getConversations());
      setConversations(convList);
      const nextActive = convList[0] ?? null;
      setCurrentConversation(nextActive);
      persistActiveConversationId(nextActive);
      setCurrentTab('ask');
    } catch (e: any) {
      if (e?.status === 401 || e?.message === 'ADMIN_AUTH_REQUIRED') {
        setShowAuthModal(false);
        setCurrentTab('admin');
        return;
      }
      console.error('Failed to reset demo store:', e);
    }
  };

  const handleClearAllData = async () => {
    try {
      await api.clearAllConversations();
      setConversations([]);
      setCurrentConversation(null);
      persistActiveConversationId(null);
      setCurrentTab('home');
    } catch (e) {
      console.error(e);
    }
  };

  const handleSignOut = () => {
    api.logoutAdmin();
    setIsAdminAuthenticated(false);
    try {
      localStorage.removeItem(USER_PROFILE_KEY);
      localStorage.removeItem(GUEST_ENTERED_KEY);
      localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
    } catch {}
    const guestProfile = DEMO_PERSONAS.find((p) => p.id === 'user_guest') || DEFAULT_USER;
    setCurrentUser({ ...guestProfile, preferred_language: language });
    setCurrentConversation(null);
    setInitialAskQuery('');
    setAutoRecordVoice(false);
    setShowAuthModal(false);
    setShowOnboarding(false);
    setCurrentTab('home');
    setShowWelcome(true);
  };

  if (showWelcome) {
    return (
      <>
        <WelcomePage
          language={language}
          onLanguageChange={handleLanguageChange}
          onOpenSignUp={() => {
            setAuthInitialTab('profile');
            setShowAuthModal(true);
          }}
          onOpenLogIn={() => {
            setAuthInitialTab('personas');
            setShowAuthModal(true);
          }}
          onContinueAsGuest={handleContinueAsGuest}
        />

        {showAuthModal && (
          <AuthModal
            language={language}
            currentUser={currentUser}
            initialTab={authInitialTab}
            onClose={() => setShowAuthModal(false)}
            onSelectPersona={handleSelectPersona}
            onResetDemoData={isAdminAuthenticated ? handleResetDemoData : undefined}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8faf9] text-[#132a29] flex flex-col font-sans selection:bg-teal-700 selection:text-white">
      {/* 1. Persistent Top Emergency Banner */}
      <EmergencyHelpBanner
        language={language}
        onNavigateUrgentPage={() => setCurrentTab('urgent')}
      />

      {/* Main Layout Container with Sidebar and Content */}
      <div className="flex flex-1 relative">
        {/* Desktop Left Sidebar & Mobile Bottom Navigation */}
        <Navigation
          currentTab={currentTab}
          language={language}
          onSelectTab={(tab) => {
            setCurrentTab(tab);
            setAutoRecordVoice(false);
          }}
        />

        {/* Primary Content View Area */}
        <main className="flex-1 flex flex-col min-w-0 pb-24 md:pb-6">
          {/* Top Application Header */}
          <AppHeader
            language={language}
            onLanguageChange={handleLanguageChange}
            onOpenUrgent={() => setCurrentTab('urgent')}
            onOpenAuth={() => {
              setAuthInitialTab('personas');
              setShowAuthModal(true);
            }}
            currentUser={currentUser}
            onResetDemoData={isAdminAuthenticated ? handleResetDemoData : undefined}
          />

          {/* Active Screen Routing */}
          <div className="flex-1">
            {currentTab === 'home' && (
              <HomePage
                language={language}
                recentConversations={conversations}
                onStartVoice={handleStartVoice}
                onStartText={handleStartText}
                onSelectTopic={handleSelectTopic}
                onOpenConversation={handleOpenConversation}
                onOpenUrgent={() => setCurrentTab('urgent')}
                onOpenLibrary={() => setCurrentTab('library')}
              />
            )}

            {currentTab === 'ask' && (
              <AskPage
                currentConversation={currentConversation}
                language={language}
                userProfile={currentUser}
                onLanguageChange={handleLanguageChange}
                onNewConversation={() => handleNewConversation()}
                onOpenAuth={() => {
                  setAuthInitialTab('personas');
                  setShowAuthModal(true);
                }}
                onUpdateConversation={(updated) => {
                  setCurrentConversation(updated);
                  persistActiveConversationId(updated);
                  setConversations((prev) =>
                    deduplicateAndSortConversations([updated, ...prev])
                  );
                }}
                initialQuery={initialAskQuery}
                autoRecord={autoRecordVoice}
              />
            )}

            {currentTab === 'library' && (
              <LibraryPage
                language={language}
                onAskAboutArticle={handleAskAboutArticle}
                onOpenKnowledgeBase={() => setCurrentTab('knowledge')}
              />
            )}

            {currentTab === 'knowledge' && (
              <KnowledgeBasePage
                language={language}
                onAskAboutArticle={handleAskAboutArticle}
              />
            )}

            {currentTab === 'history' && (
              <HistoryPage
                language={language}
                onOpenConversation={handleOpenConversation}
                onNewConversation={() => handleNewConversation()}
                onConversationDeleted={(deletedId) => {
                  setConversations((prev) => prev.filter((c) => c.id !== deletedId));
                  setCurrentConversation((prev) => {
                    if (prev?.id === deletedId) {
                      persistActiveConversationId(null);
                      return null;
                    }
                    return prev;
                  });
                }}
                onAllConversationsCleared={() => {
                  setConversations([]);
                  setCurrentConversation(null);
                  persistActiveConversationId(null);
                }}
              />
            )}

            {currentTab === 'settings' && (
              <SettingsPage
                preferences={preferences}
                onUpdatePreferences={(updates) => {
                  setPreferences((p) => ({ ...p, ...updates }));
                  if (updates.language) {
                    setLanguage(updates.language);
                    try {
                      localStorage.setItem(LANGUAGE_STORAGE_KEY, updates.language);
                    } catch {}
                  }
                }}
                onClearAllData={handleClearAllData}
                onSignOut={handleSignOut}
                onResetDemoData={isAdminAuthenticated ? handleResetDemoData : undefined}
              />
            )}

            {currentTab === 'urgent' && (
              <UrgentHelpPage
                language={language}
                onBack={() => setCurrentTab('home')}
                userProfile={currentUser}
                onEditMedicalId={() => {
                  setAuthInitialTab('profile');
                  setShowAuthModal(true);
                }}
              />
            )}

            {currentTab === 'admin' && (
              <AdminPage
                language={language}
                onResetDemoData={handleResetDemoData}
                onAdminAuthChange={setIsAdminAuthenticated}
                onBackToApp={() => setCurrentTab('home')}
              />
            )}
          </div>
        </main>
      </div>

      {/* Onboarding Modal */}
      {showOnboarding && (
        <OnboardingModal
          preferences={preferences}
          onSavePreferences={(prefs) => {
            setPreferences((p) => ({ ...p, ...prefs }));
            if (prefs.language) setLanguage(prefs.language);
            api.updatePreferences(prefs).catch(console.error);
          }}
          onComplete={() => {
            localStorage.setItem('arogya_onboarded_v1', 'true');
            setShowOnboarding(false);
          }}
        />
      )}

      {/* Authentication / Persona Switching Dialog */}
      {showAuthModal && (
        <AuthModal
          language={language}
          currentUser={currentUser}
          initialTab={authInitialTab}
          onClose={() => setShowAuthModal(false)}
          onSelectPersona={handleSelectPersona}
          onSignOut={handleSignOut}
          onResetDemoData={isAdminAuthenticated ? handleResetDemoData : undefined}
        />
      )}
    </div>
  );
}
