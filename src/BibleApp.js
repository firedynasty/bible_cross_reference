/* eslint-disable no-unused-vars, react-hooks/exhaustive-deps */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Book, Link, ChevronRight, History, BookOpen, Save, Database, Download } from 'lucide-react';
import TextToSpeech from './components/TextToSpeech';
import FurtherReadingModal from './components/FurtherReadingModal';
import ClassicalMusicModal from './components/ClassicalMusicModal';
import YouTubeVideoModal from './components/YouTubeVideoModal';
import OutlineModal from './components/OutlineModal';
import VerseCommentaryModal from './components/VerseCommentaryModal';
import HintsModal from './components/HintsModal';
import VerseMemorizeModal from './components/VerseMemorizeModal';
import ChineseBreakdownModal from './components/ChineseBreakdownModal';
import SongMemorizeModal, { parseSongTxt } from './components/SongMemorizeModal';
import { getStorytimeAudioUrl } from './data/storytimeAudio';
import { getRhymeAudioUrl } from './data/rhymeAudio';
import { getBaseUrl } from './lib/utils';
import ChapterAudioModal from './components/ChapterAudioModal';
import RhymeSongsModal from './components/RhymeSongsModal';
import CopyChaptersModal from './components/CopyChaptersModal';
import { copyChapterBooks } from './lib/copyChapters';

// Import Firebase modules
import { initializeApp } from 'firebase/app';
import { getDatabase, ref, get, set, onValue } from 'firebase/database';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyB0_4AT0jzRoSeV5jK4rN4Ah7BTKKTl78I",
  authDomain: "linked-in-creators.firebaseapp.com",
  databaseURL: "https://linked-in-creators-default-rtdb.firebaseio.com",
  projectId: "linked-in-creators",
  storageBucket: "linked-in-creators.appspot.com",
  messagingSenderId: "282570385061",
  appId: "1:282570385061:web:24fcf17921e99540984f4c",
  measurementId: "G-5G6JG8VERG"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

// Firebase database name for Bible chapter positions
const theVocabDatabaseName = 'BibleChapterDatabase';

// External links for dropdown
const linksOut = {
  "Bible mobile": "https://cdpn.io/pen/debug/KwVxmKR",
  "Holy Spirit": "https://www.youtube.com/watch?v=QuY5YPORvfs&t=1823s",
  "Test" : "https://www.google.com"
};

// getBaseUrl moved to src/lib/utils.js (imported above)

// Helper function to parse and render glosses from parentheses
const renderWithGlosses = (text, showGlosses) => {
  if (!text) return text;

  // If glosses are disabled, remove them completely
  if (!showGlosses) {
    return text.replace(/\s*\([^)]+\)/g, '');
  }

  // Parse glosses: word(definition) or word (definition)
  const parts = [];
  let lastIndex = 0;
  const regex = /(\w+)\s*\(([^)]+)\)/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }

    // Add the glossed word
    const word = match[1];
    const definition = match[2];

    parts.push(
      <span key={match.index} className="gloss" style={{ position: 'relative', display: 'inline' }}>
        <span
          className="gloss-text"
          style={{
            borderBottom: '1px dotted #999',
            cursor: 'help'
          }}
        >
          {word}
        </span>
        <span
          className="gloss-def"
          style={{
            position: 'absolute',
            bottom: '-1.3em',
            left: '0',
            fontSize: '0.7em',
            color: '#666',
            fontStyle: 'italic',
            whiteSpace: 'nowrap',
            pointerEvents: 'none'
          }}
        >
          {definition}
        </span>
      </span>
    );

    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts.length > 0 ? parts : text;
};

// Firebase Key Selector Component
const FirebaseKeySelector = ({ onSelect, onSave, currentBook, currentChapter, currentTranslation, onApplyTranslationToPane1, onApplyTranslationToPane2, selectedDropdownTranslation, setSelectedDropdownTranslation, translations, isMobileView, isTabletView, stickyPane, isDarkMode, onNextChapter, bibleData, setSelectedBook, firebaseEnabled, onFirebaseToggle, showGlosses, onGlossToggle, onDarkModeToggle, onTouchScrollModeChange, touchScrollMode, viewMode, onViewModeToggle, gridReadMode, onGridReadModeToggle }) => {
  const [savedPositions, setSavedPositions] = useState([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Touch scroll modes definition (for the cycling button)
  const touchScrollModes = [
    { id: 'disabled', label: 'X', description: 'Text selection enabled - no auto-scroll' },
    { id: 'right-only', label: 'R P', description: 'Touch right pane triggers page down' },
    { id: 'both-panes', label: 'Both Panes', description: 'Touch either pane triggers page down' },
    { id: 'right-reduced', label: 'R R', description: 'Touch right pane with smaller scroll' },
    { id: 'right-independent', label: 'R I', description: 'Touch right pane scrolls only right pane (no sync)' }
  ];

  // Load saved positions from Firebase
  useEffect(() => {
    // Only load Firebase data if Firebase is enabled
    if (!firebaseEnabled) {
      setLoading(false);
      setSavedPositions([]);
      return;
    }

    const loadFirebaseKeys = async () => {
      try {
        setLoading(true);
        const bibleDbRef = ref(database, `${theVocabDatabaseName}/`);
        
        onValue(bibleDbRef, (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.val();
            const positions = [];
            
            // Process the data
            Object.keys(data).forEach(key => {
              const position = data[key];
              positions.push({
                key,
                value: position
              });
            });
            
            setSavedPositions(positions);
          } else {
            console.log('No saved positions found');
            setSavedPositions([]);
          }
          setLoading(false);
        });
      } catch (error) {
        console.error('Error loading Firebase keys:', error);
        setLoading(false);
      }
    };

    loadFirebaseKeys();
  }, [firebaseEnabled, refreshTrigger]);

  // Format saved position for display
  const formatPositionDisplay = (position) => {
    if (!position) return 'Empty position';
    
    try {
      const data = typeof position === 'string' ? JSON.parse(position) : position;
      
      if (!data.bookAbbrev) return 'Invalid position data';
      
      return `${data.bookAbbrev || 'Unknown'} ${data.chapter || '1'} (${data.translation?.split('_')[0] || 'en'})`;
    } catch (error) {
      console.error('Error parsing position:', error);
      return 'Invalid position format';
    }
  };

  // Handle saving current position to selected key
  const handleSave = () => {
    // Determine which position to save to
    let savePosition;
    
    if (selectedKey && selectedKey.includes('-position')) {
      // If a position is selected in the dropdown, save to that position (overwrite)
      savePosition = selectedKey.split('-')[0];
      console.log(`Saving to selected position ${savePosition} (overwriting existing)`);
    } else {
      // If no position is selected, find the next available position slot (1-4)
      const existingPositions = savedPositions.map(p => parseInt(p.key.split('-')[0]));
      let nextPosition = 1;
      while (existingPositions.includes(nextPosition) && nextPosition <= 4) {
        nextPosition++;
      }
      // If all positions 1-4 are taken, default to position 1 (overwrite)
      savePosition = nextPosition <= 4 ? nextPosition.toString() : '1';
      console.log(`No position selected, saving to next available position ${savePosition}`);
    }

    // Create the key string in the expected format
    const keyToSave = `${savePosition}-position`;

    // Create position data object
    const positionData = JSON.stringify({
      bookAbbrev: currentBook?.abbrev,
      chapter: currentChapter,
      translation: currentTranslation,
      timestamp: Date.now(),
      stickyPane: stickyPane
    });

    console.log(`Saving to position ${savePosition}: ${keyToSave}`);
    
    // Keep the current selection to show confirmation
    setSelectedKey(keyToSave);
    
    // Save the data
    onSave(keyToSave, positionData);
    
    // Trigger refresh of saved positions after a short delay to allow Firebase save to complete
    setTimeout(() => {
      setRefreshTrigger(prev => prev + 1);
    }, 500);
  };

  // Handle loading position from selected key
  const handleLoad = () => {
    if (!selectedKey) {
      console.warn('Load aborted: No position selected');
      return;
    }

    // Call the onSelect function to load the position
    onSelect(selectedKey);
  };

  // Get key number from key string (e.g., "1-position" returns "1")
  const getKeyNumber = (key) => {
    const parts = key.split('-');
    return parts[0];
  };

  return (
    <div className="flex items-center space-x-2 hidden">
      {/* Next Translation button */}
      <button
        onClick={() => {
          try {
            // Find current translation index
            const currentIndex = translations.findIndex(t => t.id === selectedDropdownTranslation);
            
            // Calculate next index (loops back to 0 after last item)
            const nextIndex = (currentIndex + 1) % translations.length;
            const nextTranslation = translations[nextIndex].id;
            
            // Skip Hebrew translations if they cause issues
            let finalTranslation = nextTranslation;
            if (nextTranslation.includes('he_heb')) {
              const afterHebrewIndex = (nextIndex + 1) % translations.length;
              if (translations[afterHebrewIndex] && !translations[afterHebrewIndex].id.includes('he_heb')) {
                finalTranslation = translations[afterHebrewIndex].id;
              }
            }
            
            // Update dropdown selection
            setSelectedDropdownTranslation(finalTranslation);
            
            // Apply translation with delay to prevent scroll errors
            setTimeout(() => {
              try {
                onApplyTranslationToPane2(finalTranslation);
              } catch (error) {
                console.warn('Error applying translation:', error);
              }
            }, 150);
          } catch (error) {
            console.warn('Error cycling translation:', error);
          }
        }}
        className={`flex items-center px-2 py-1 text-sm ${isDarkMode ? 'bg-blue-700' : 'bg-blue-500'} text-white rounded hover:bg-blue-600 transition-colors`}
        title="Cycle to next translation and apply to pane 2"
      >
        <ChevronRight className="w-3 h-3 mr-1" />
        Next Transl (n)
      </button>
      
      <select
        className={`firebase-position-select border ${isDarkMode ? 'border-gray-600 bg-gray-700 text-white' : 'border-gray-300 bg-white'} rounded p-1 text-sm`}
        value={selectedKey}
        onChange={(e) => {
          const newKey = e.target.value;
          setSelectedKey(newKey);
          
          // Don't automatically load - let user manually trigger with '7' key or Load button
        }}
      >
        <option value="">Select position...</option>
        {savedPositions.map((position) => (
          <option key={position.key} value={position.key}>
            {getKeyNumber(position.key)}-{formatPositionDisplay(position.value)}
          </option>
        ))}
      </select>
      
      <button
        onClick={handleSave}
        disabled={loading}
        className={`flex items-center px-2 py-1 text-sm ${isDarkMode ? 'bg-green-700' : 'bg-green-500'} text-white rounded hover:bg-green-600 transition-colors disabled:${isDarkMode ? 'bg-gray-600' : 'bg-gray-300'}`}
        title="Save current position"
      >
        Save(g)
      </button>
      
      <button
        onClick={handleLoad}
        disabled={loading}
        className={`ml-2 flex items-center px-2 py-1 text-sm ${isDarkMode ? 'bg-blue-700' : 'bg-blue-500'} text-white rounded hover:bg-blue-600 transition-colors disabled:${isDarkMode ? 'bg-gray-600' : 'bg-gray-300'}`}
        title="Load from selected position"
      >
        Load(v)
      </button>
      
      {/* Firebase Toggle Button */}
      <button
        onClick={() => onFirebaseToggle && onFirebaseToggle(!firebaseEnabled)}
        className={`ml-2 flex items-center px-2 py-1 text-sm rounded transition-colors ${
          firebaseEnabled 
            ? (isDarkMode ? 'bg-blue-700 text-white' : 'bg-blue-500 text-white hover:bg-blue-600')
            : (isDarkMode ? 'bg-gray-600 text-gray-300' : 'bg-gray-400 text-gray-700 hover:bg-gray-500')
        }`}
        title={`Firebase loading is ${firebaseEnabled ? 'ON' : 'OFF'} - Click to toggle`}
      >
        <Database className="h-3 w-3 mr-1" />
        {firebaseEnabled ? 'ON' : 'OFF'}
      </button>

      {/* Apply translation to pane 2 */}
      <button
        onClick={() => {
          onApplyTranslationToPane2(selectedDropdownTranslation);
        }}
        className={`ml-2 flex items-center px-2 py-1 text-sm ${isDarkMode ? 'bg-purple-700' : 'bg-purple-500'} text-white rounded hover:bg-purple-600 transition-colors hidden`}
        title="Apply selected translation to secondary pane"
      >
        <span className="flex items-center">
          <BookOpen className="h-3 w-3" />
          <span className="text-xs font-bold ml-0.5 mr-1">2</span>
        </span>
        Apply
      </button>


      {/* Next Chapter button */}
      <button
        onClick={() => {
          if (currentBook && currentChapter < currentBook.chapters.length) {
            onNextChapter(currentChapter + 1, true);
          } else if (bibleData && bibleData.length > 0) {
            // Try to go to next book
            const currentBookIndex = bibleData.findIndex(b => b.abbrev === currentBook?.abbrev);
            if (currentBookIndex !== -1 && currentBookIndex < bibleData.length - 1) {
              const nextBook = bibleData[currentBookIndex + 1];
              setSelectedBook(nextBook);
              setTimeout(() => {
                onNextChapter(1, true);
              }, 100);
            }
          }
        }}
        className={`ml-2 flex items-center px-2 py-1 text-sm ${isDarkMode ? 'bg-green-700' : 'bg-green-500'} text-white rounded hover:bg-green-600 transition-colors`}
        title="Go to next chapter (same as pressing 'm' key)"
      >
        Next Ch
      </button>

    </div>
  );
};

// Navigation Placeholder Component
let _soakingAudio = null;
function toggleSoaking() {
  if (!_soakingAudio) {
    _soakingAudio = new Audio('https://www.dropbox.com/scl/fi/hiz6z82rwhpjhr1ip6ipm/QUIET-TIME-WITH-GOD-Soaking-worship-instrumental-Prayer-and-Devotional-OsgkVc-pWv8.mp3?rlkey=w99i60rnicu9asf4ev6vk958a&st=kardpkw1&raw=1');
    _soakingAudio.preload = 'auto';
    _soakingAudio.addEventListener('ended', () => {
      const btn = document.getElementById('soaking-btn');
      if (btn) btn.textContent = 'Soaking(s)';
    });
  }
  if (!_soakingAudio.paused) {
    _soakingAudio.pause();
    return false;
  } else {
    const randomTime = Math.random() * 3000;
    _soakingAudio.currentTime = randomTime;
    _soakingAudio.play().catch(() => {});
    return true;
  }
}

const NavigationPlaceholder = ({
  book,
  chapter,
  getBookName,
  onNavigate,
  onSyncModeChange,
  syncMode,
  onStickyPaneChange,
  stickyPane,
  onAudioClick,
  onClipboardClick,
  onDarkModeToggle,
  isDarkMode,
  isSepiaMode,
  touchScrollMode,
  onTouchScrollModeChange,
  touchScrollModes,
  rightPaneBibleData,
  rightPaneTranslation,
  resetScrollTimerRef,
  speechVolume,
  showGlosses,
  onGlossToggle,
  translations,
  onTranslationChange,
  verseFilterData,
  showFilteredVersesOnly,
  setShowFilteredVersesOnly,
  filterFileName,
  handleVerseFilterFile,
  viewMode,
  onViewModeToggle,
  showPane2Only,
  onPane2OnlyToggle,
  dualPanePD,
  onDualPanePDToggle,
  onShowVerseGrid,
  chineseBibleData,
  lastGridVerse,
  pane2Book,
  pane2Chapter,
  gridReadMode,
  onGridReadModeToggle,
  onNextChapter,
  onQA,
  showStudyQModal,
  onQuiz,
  showQuizModal,
  onWords,
  showWordsModal,
  onQuiz2,
  showQuiz2Modal,
  onBuckets,
  showBucketsModal,
  onCursive,
  showCursiveModal,
  onBreathe,
  showBreatheModal,
  onNotes,
  showNotesModal,
  sidebarLang,
  onSidebarLangCycle,
  onLangToggleOpen,
  showVerseGrid,
  showSpanishGrid,
  showHebrewGrid,
  showFrenchGrid,
  fontScale,
  onFontScaleDown,
  onFontScaleUp,
  onClassicalMusic,
  onClassicalTogglePlay,
  classicalPlaying,
  onChapterAudio,
  verseSelectControls,
  mobilePanePill,
  onYouTubeVideo,
  isYouTubePlaying,
  onYouTubeTogglePlay,
  onDramatizedVideo,
  onDramatizedTogglePlay,
  isDramatizedPlaying,
  ytMode,
  onYtModeChange,
  showPane2Syllables,
  onTogglePane2Syllables,
  syllabifyText,
  onRefPrompt,
  onClipboardRef,
  isFeatureVisible,
  showScriptureWriting,
  onScriptureWritingToggle
}) => {
  const [navigationHistory, setNavigationHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showTouchDropdown, setShowTouchDropdown] = useState(false);
  const [showLinksDropdown, setShowLinksDropdown] = useState(false);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showTouchDropdown && !event.target.closest('.relative')) {
        setShowTouchDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showTouchDropdown]);




  // Update navigation history only when manually selecting a book or chapter
  // We'll track this separately from cross-reference navigation
  useEffect(() => {
    if (book) {
      // Check if this location is already the last item in history
      const lastItem = navigationHistory[navigationHistory.length - 1];
      if (!lastItem || lastItem.book !== book.abbrev || lastItem.chapter !== chapter) {
        // Add to history, keeping only the last 10 items
        setNavigationHistory(prev => {
          const newHistory = [...prev, { book: book.abbrev, chapter, timestamp: Date.now() }];
          return newHistory.slice(-10); // Keep only last 10 entries
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, chapter]); // Intentionally omitting navigationHistory to prevent infinite loops
  
  if (!book) return null;
  
  return (
    <div className="relative">
      {/* Current Location Display */}
      <div className="flex flex-wrap gap-y-2 items-center bg-blue-50 px-2 py-1 rounded-md text-blue-800 text-sm">
        {mobilePanePill}

        {/* Reference Prompt Button */}
        {isFeatureVisible('ref') && <button
          onClick={() => onRefPrompt && onRefPrompt()}
          className="ml-2 px-2 py-0.5 rounded focus:outline-none text-xs bg-blue-500 text-white hover:bg-blue-600 font-semibold"
          title="Go to a Bible reference (e)"
        >
          Ref(e)
        </button>}

        {/* Notes Button */}
        <button
          onClick={() => onNotes && onNotes()}
          className={`ml-2 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${showNotesModal ? 'bg-amber-600 text-white' : 'bg-amber-500 text-white hover:bg-amber-600'}`}
          title="Open notes (synced to Dropbox)"
        >
          Notes
        </button>

        {/* Clipboard ch:v Button - reads clipboard for chapter:verse and navigates */}
        {isFeatureVisible('clipboardRef') && <button
          onClick={() => onClipboardRef && onClipboardRef()}
          className="ml-2 px-2 py-0.5 rounded focus:outline-none text-xs bg-green-600 text-white hover:bg-green-700 font-semibold"
          title="Read clipboard for chapter:verse and go to that verse"
        >
          ch:v
        </button>}

        {/* Search NIV - opens search-niv.netlify.app in new tab */}
        {isFeatureVisible('searchNiv') && <button
          onClick={() => window.open('https://search-niv.netlify.app/', '_blank')}
          className="ml-2 px-2 py-0.5 rounded focus:outline-none text-xs bg-purple-600 text-white hover:bg-purple-700 font-semibold"
          title="Open search-niv.netlify.app"
        >
          search-.com
        </button>}

        {/* Pane 2 Only - hides pane 1 for full-width pane 2 */}
        {isFeatureVisible('pane2Only') && <button
          onClick={() => onPane2OnlyToggle && onPane2OnlyToggle()}
          className={`ml-2 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${showPane2Only ? 'bg-orange-600 text-white hover:bg-orange-700' : 'bg-orange-500 text-white hover:bg-orange-600'}`}
          title={showPane2Only ? 'Showing pane 2 only — click to restore split view' : 'Show pane 2 only (hide pane 1)'}
        >
          {showPane2Only ? 'P2:ON' : 'P2 Only'}
        </button>}

        {/* Scripture Writing toggle */}
        {isFeatureVisible('scriptureWriting') && <button
          onClick={() => onScriptureWritingToggle && onScriptureWritingToggle()}
          className={`ml-2 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${showScriptureWriting ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-indigo-500 text-white hover:bg-indigo-600'}`}
          title={showScriptureWriting ? 'Hide scripture writing panel' : 'Show scripture writing panel'}
        >
          {showScriptureWriting ? 'Write:ON' : 'Write'}
        </button>}

        {/* Syllable toggle for pane 2 */}
        {isFeatureVisible('syllable') && <button
          onClick={() => onTogglePane2Syllables && onTogglePane2Syllables()}
          className={`ml-2 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${showPane2Syllables ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-indigo-500 text-white hover:bg-indigo-600'}`}
          title={showPane2Syllables ? 'Syllable breaks ON (click to hide)' : 'Show syllable breaks in pane 2'}
        >
          {showPane2Syllables ? 'Syl: ON' : 'Syllable'}
        </button>}

        {/* Dark Mode Toggle Button */}
        {isFeatureVisible('darkMode') && <button
          onClick={() => onDarkModeToggle && onDarkModeToggle()}
          className={`ml-2 px-2 py-0.5 rounded focus:outline-none ${
            isDarkMode
              ? 'bg-white text-gray-900 hover:bg-gray-100'
              : 'bg-gray-700 text-white hover:bg-gray-800'
          }`}
          title={isDarkMode ? "Switch to sepia mode" : isSepiaMode ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDarkMode ? 'Sepia (d)' : isSepiaMode ? 'Light (d)' : 'Dark (d)'}
        </button>}

        {/* Gloss Toggle Button */}
        <button
          onClick={() => onGlossToggle && onGlossToggle()}
          className={`hidden ml-2 px-2 py-0.5 rounded focus:outline-none ${
            showGlosses
              ? 'bg-purple-100 text-purple-700 hover:bg-purple-200'
              : 'bg-gray-300 text-gray-600 hover:bg-gray-400'
          }`}
          title={showGlosses ? "Hide glosses (definitions)" : "Show glosses (definitions)"}
        >
          {showGlosses ? 'Gloss: ON' : 'Gloss: OFF'}
        </button>

        {/* External Links Dropdown */}
        <div className="relative ml-2 flex-shrink-0 hidden">
          <button
            onClick={() => setShowLinksDropdown(!showLinksDropdown)}
            className="px-2 py-0.5 bg-blue-200 hover:bg-blue-300 rounded text-xs font-bold"
            title="External Links"
          >
            links
          </button>

          {showLinksDropdown && (
            <div className="absolute right-0 mt-2 w-32 bg-white border border-gray-200 rounded-md shadow-lg z-10">
              {Object.entries(linksOut).map(([label, url]) => (
                <button
                  key={label}
                  onClick={() => {
                    const bookName = book.book || getBookName(book.abbrev);
                    const clipText = `${bookName} ${chapter}`;
                    navigator.clipboard.writeText(clipText).catch(() => {});
                    window.open(url, '_blank');
                    setShowLinksDropdown(false);
                  }}
                  className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Show All Verses Toggle Button - hidden */}
        {false && verseFilterData && (
          <button
            onClick={() => setShowFilteredVersesOnly(!showFilteredVersesOnly)}
            className={`ml-2 px-2 py-0.5 rounded text-xs font-bold ${
              showFilteredVersesOnly
                ? 'bg-orange-200 hover:bg-orange-300'
                : 'bg-gray-200 hover:bg-gray-300'
            }`}
            title={showFilteredVersesOnly ? "Show all verses" : "Show filtered verses only"}
          >
            {showFilteredVersesOnly ? '👁️' : '👁️‍🗨️'}
          </button>
        )}

        {/* Font Size Controls */}
        {(isFeatureVisible('fontMinus') || isFeatureVisible('fontPlus')) && (
          <span className="ml-2 flex items-center gap-0.5">
            <span className="text-xs text-gray-500 mr-0.5">font:</span>
            {isFeatureVisible('fontMinus') && <button
              onClick={onFontScaleDown}
              className="px-2 py-0.5 rounded focus:outline-none text-xs bg-gray-100 text-gray-700 hover:bg-gray-200 font-bold"
              title="Decrease font size"
            >-</button>}
            {isFeatureVisible('fontPlus') && <button
              onClick={onFontScaleUp}
              className="px-2 py-0.5 rounded focus:outline-none text-xs bg-gray-100 text-gray-700 hover:bg-gray-200 font-bold"
              title="Increase font size"
            >+</button>}
          </span>
        )}

        {/* Language cycle + open buttons */}
        {(() => {
          const langColors = {
            en: 'bg-gray-500 hover:bg-gray-600',
            cant: 'bg-amber-500 hover:bg-amber-600',
            chin: 'bg-green-500 hover:bg-green-600',
            heb: 'bg-indigo-500 hover:bg-indigo-600',
            span: 'bg-orange-500 hover:bg-orange-600',
            fr: 'bg-blue-600 hover:bg-blue-700',
          };
          const isOpen = showVerseGrid || showSpanishGrid || showHebrewGrid || showFrenchGrid;
          const label = sidebarLang || 'en';
          const colorClass = langColors[label];
          return (
            <>
              {(isFeatureVisible('youtube') || isFeatureVisible('youtubeDramatized')) && (() => {
                const isDrm = ytMode === 'drm';
                const isPlaying = isDrm ? isDramatizedPlaying : isYouTubePlaying;
                const bg = isDrm ? 'linear-gradient(45deg,#7b6,#5a5)' : 'linear-gradient(45deg,#888,#666)';
                const ytFill = isDrm ? '#c00' : 'red';
                const label = isDrm ? 'drm' : 'kjv';
                const title = isDrm ? 'Dramatized audio (NKJV)' : 'Book overview video (KJV)';
                return (
                  <>
                    {/* Mode toggle */}
                    <span className="ml-1 flex rounded overflow-hidden" style={{fontSize:10,border:'1px solid #555'}}>
                      {['kjv','drm'].map(mode => (
                        <button
                          key={mode}
                          onClick={() => onYtModeChange && onYtModeChange(mode)}
                          style={{padding:'2px 6px',background: ytMode === mode ? (mode === 'drm' ? '#5a5' : '#666') : '#333',color: ytMode === mode ? '#fff' : '#999',cursor:'pointer',border:'none'}}
                        >{mode}</button>
                      ))}
                    </span>
                    {/* Open modal button */}
                    <button
                      className={`ml-1 rounded focus:outline-none ${isPlaying ? 'ring-2 ring-white ring-offset-1 ring-offset-red-600' : ''}`}
                      style={{padding:'4px 10px',background:bg,cursor:'pointer',display:'flex',alignItems:'center',gap:'4px'}}
                      title={title}
                      onClick={() => isDrm ? (onDramatizedVideo && onDramatizedVideo()) : (onYouTubeVideo && onYouTubeVideo())}
                    >
                      <svg width="22" height="16" viewBox="0 0 68 48" style={{flexShrink:0}}><path d="M66.5 7.7s-.7-4.7-2.7-6.8C61-1.7 58-1.7 56.6-1.9 47.3-2.6 34-2.6 34-2.6s-13.3 0-22.6.7C10-1.7 7-1.7 4.2.9 2.2 3 1.5 7.7 1.5 7.7S.8 13.2.8 18.8v5.2c0 5.5.7 11.1.7 11.1s.7 4.7 2.7 6.8c2.8 2.6 6.4 2.5 8 2.8 5.8.5 24.8.7 24.8.7s13.3 0 22.6-.7c1.4-.2 4.4-.2 7.2-2.8 2-2.1 2.7-6.8 2.7-6.8s.7-5.5.7-11.1v-5.2c0-5.6-.7-11.1-.7-11.1z" fill={ytFill}/><path d="M27 33V13l18.2 10L27 33z" fill="white"/></svg>
                      <span style={{fontSize:10,color:'#ddd'}}>yt</span>
                    </button>
                    {/* Play/pause button */}
                    <button
                      className="rounded focus:outline-none"
                      style={{padding:'4px 8px',background:bg,cursor:'pointer',display:'flex',alignItems:'center'}}
                      title={isPlaying ? 'Pause' : 'Play'}
                      onClick={() => isDrm ? (onDramatizedTogglePlay && onDramatizedTogglePlay()) : (onYouTubeTogglePlay && onYouTubeTogglePlay())}
                    >
                      {isPlaying ? (
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="white"><rect x="2" y="1" width="4" height="12" rx="1"/><rect x="8" y="1" width="4" height="12" rx="1"/></svg>
                      ) : (
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="white"><polygon points="2,1 13,7 2,13"/></svg>
                      )}
                    </button>
                  </>
                );
              })()}
              {isFeatureVisible('lang') && <>
              <span className="ml-2" style={{ fontSize: 16 }}>🔊</span>
              <button
                onClick={onSidebarLangCycle}
                className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs text-white font-semibold ${colorClass}`}
                title="Cycle language (en / cant / chin / heb / span / fr)"
              >
                {label}
              </button>
              </>}
              {/* Freestyle Beats Toggle */}
              {isFeatureVisible('soaking') && (() => {
                const audioRef = React.createRef();
                // Use a module-level approach via data attribute on the button
                return (
                  <button
                    className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold bg-yellow-200 text-yellow-800 hover:bg-yellow-300"
                    title="Play/pause soaking worship (s)"
                    id="soaking-btn"
                    onClick={() => {
                      const playing = toggleSoaking();
                      document.getElementById('soaking-btn').textContent = playing ? '⏸ Soaking' : 'Soaking(s)';
                    }}
                  >
                    Soaking(s)
                  </button>
                );
              })()}
              {isFeatureVisible('classical') && <button
                className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold bg-amber-100 text-amber-900 hover:bg-amber-200"
                title="Open classical music player"
                onClick={() => onClassicalMusic && onClassicalMusic()}
              >
                🎻
              </button>}
              {isFeatureVisible('chapterAudio') && <button
                className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold bg-pink-100 text-pink-900 hover:bg-pink-200"
                title="Open swipe audio player (KJV / Story Time)"
                onClick={() => onChapterAudio && onChapterAudio()}
              >
                🎧
              </button>}
              {isFeatureVisible('verseSelect') && verseSelectControls}
              {isFeatureVisible('classicalPlay') && <button
                className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${
                  classicalPlaying
                    ? 'bg-red-200 text-red-800 hover:bg-red-300'
                    : 'bg-green-200 text-green-800 hover:bg-green-300'
                }`}
                title={classicalPlaying ? 'Pause classical music' : 'Play classical music'}
                onClick={() => onClassicalTogglePlay && onClassicalTogglePlay()}
              >
                {classicalPlaying ? '⏸' : '▶'}
              </button>}
            </>
          );
        })()}

        {/* Grid TTS Read Mode Toggle - hidden */}
        <button
          onClick={() => onGridReadModeToggle && onGridReadModeToggle()}
          className={`hidden ml-2 px-2 py-0.5 rounded focus:outline-none text-xs ${
            gridReadMode === 'undelimit'
              ? 'bg-purple-100 text-purple-700 hover:bg-purple-200'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
          title={gridReadMode === 'undelimit' ? 'Auto-read: reads full verse with pauses (click to switch to part-by-part)' : 'Part-by-part: click to advance each segment (click to switch to auto-read)'}
        >
          {gridReadMode === 'undelimit' ? 'Auto' : 'Parts'}
        </button>

        {/* Touch Options Cycling Button - hidden */}
        <button
          onClick={() => {
            const currentIndex = touchScrollModes.findIndex(mode => mode.id === touchScrollMode);
            const nextIndex = (currentIndex + 1) % touchScrollModes.length;
            onTouchScrollModeChange(touchScrollModes[nextIndex].id);
          }}
          className="hidden ml-2 px-2 py-0.5 rounded focus:outline-none bg-gray-100 text-gray-700 hover:bg-gray-200 flex items-center"
          title={`Current: ${touchScrollModes.find(mode => mode.id === touchScrollMode)?.label || 'Unknown'} - Click to cycle through touch options`}
        >
          {touchScrollModes.find(mode => mode.id === touchScrollMode)?.label || 'Disabled'}
          <svg className="w-3 h-3 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
          </svg>
        </button>
        
        {/* Text to Speech Component */}
        <TextToSpeech
          rightPaneBibleData={rightPaneBibleData}
          currentBook={pane2Book ? pane2Book.abbrev : book.abbrev}
          currentChapter={pane2Chapter || chapter}
          rightPaneTranslation={rightPaneTranslation}
          speechVolume={speechVolume}
          translations={translations}
          onTranslationChange={onTranslationChange}
          chineseBibleData={chineseBibleData}
          lastGridVerse={lastGridVerse}
          onNextChapter={() => onNextChapter && book && chapter < book.chapters.length && onNextChapter(chapter + 1, true)}
          onQA={onQA}
          showStudyQModal={showStudyQModal}
          onQuiz={onQuiz}
          showQuizModal={showQuizModal}
          onWords={onWords}
          showWordsModal={showWordsModal}
          onQuiz2={onQuiz2}
          showQuiz2Modal={showQuiz2Modal}
          onBuckets={onBuckets}
          showBucketsModal={showBucketsModal}
          onCursive={onCursive}
          showCursiveModal={showCursiveModal}
          onBreathe={onBreathe}
          showBreatheModal={showBreatheModal}
          showPane2Syllables={showPane2Syllables}
          onTogglePane2Syllables={onTogglePane2Syllables}
          isFeatureVisible={isFeatureVisible}
        />
        
        {/* To Clipboard Button - Hidden */}
        <button
          onClick={() => onClipboardClick && onClipboardClick()}
          className="ml-2 px-2 py-0.5 rounded focus:outline-none bg-green-100 text-green-700 hover:bg-green-200 hidden"
          title="Copy VLC command to clipboard for this chapter"
        >
          To Clip (t)
        </button>
        
        {/* Primary text - Hidden */}
        <span className="ml-3 hidden">Primary:</span>
        <span className="font-medium mx-1 hidden">{book.book || getBookName(book.abbrev)}</span>
        <ChevronRight className="h-3 w-3 mx-1 hidden" />
        <span className="font-medium hidden">Ch {chapter}</span>
        
        {/* Scroll Sync Buttons - All hidden but functionality is retained */}
        <button 
          onClick={() => onSyncModeChange('exact')}
          className="hidden ml-2 px-2 py-0.5 rounded focus:outline-none bg-blue-600 text-white"
          title="Sync KJV scroll at the same speed as primary pane"
        >
          Exact
        </button>
        {/* The faster and slower buttons are hidden but functionality is retained */}
        <button 
          onClick={() => onSyncModeChange('faster')}
          className={`hidden ml-1 px-2 py-0.5 rounded focus:outline-none ${
            syncMode === 'faster' 
              ? 'bg-green-600 text-white' 
              : 'bg-green-100 text-green-700 hover:bg-green-200'
          }`}
          title="Make KJV pane scroll faster than primary pane"
        >
          KJV faster
        </button>
        <button 
          onClick={() => onSyncModeChange('slower')}
          className={`hidden ml-1 px-2 py-0.5 rounded focus:outline-none ${
            syncMode === 'slower' 
              ? 'bg-amber-600 text-white' 
              : 'bg-amber-100 text-amber-700 hover:bg-amber-200'
          }`}
          title="Make KJV pane scroll slower than primary pane"
        >
          KJV slower
        </button>
        
        {/* Sticky Pane Controls (hidden) */}
        <div className="hidden ml-4 flex items-center border-l border-gray-300 pl-2">
          <span className="text-sm text-gray-600">Sticky:</span>
          <label className="ml-2 flex items-center cursor-pointer">
            <input
              type="radio"
              name="stickyPane"
              value="primary"
              checked={stickyPane === 'primary'}
              onChange={() => onStickyPaneChange('primary')}
              className="mr-1"
            />
            <span className="text-sm">Primary</span>
          </label>
          <label className="ml-2 flex items-center cursor-pointer">
            <input
              type="radio"
              name="stickyPane"
              value="kjv"
              checked={stickyPane === 'kjv'}
              onChange={() => onStickyPaneChange('kjv')}
              className="mr-1"
            />
            <span className="text-sm">KJV</span>
          </label>
        </div>
        
        {/* History Button - Hidden */}
        <button
          onClick={() => setShowHistory(!showHistory)}
          className="ml-2 p-0.5 rounded-full hover:bg-gray-200 focus:outline-none hidden"
          title="Navigation history"
        >
          <History className="h-3 w-3" />
        </button>


        {/* We've removed the mobile line break div to allow buttons to overflow on mobile */}
        
        
        {/* Down Arrow Button */}
        <button
          onClick={() => {
            // Simulate an ArrowDown key press event
            const event = new KeyboardEvent('keydown', {
              key: 'ArrowDown',
              code: 'ArrowDown',
              keyCode: 40,
              which: 40,
              bubbles: true,
              cancelable: true
            });
            document.dispatchEvent(event);
          }}
          className="hidden ml-2 px-2 py-1 bg-gray-200 hover:bg-gray-300 rounded text-xs font-bold"
          title="Scroll down one line (Down Arrow)"
        >
          ↓
        </button>

        {/* Scroll Control Radio Buttons - hidden */}
        <div className="hidden ml-2 items-center border-l border-gray-300 pl-2">
            <span className="text-xs text-gray-600 mr-1">SCROLL:</span>
            <label className="flex items-center cursor-pointer">
              <input
                type="radio"
                name="scrollControl"
                value="primary"
                checked={stickyPane === 'primary'}
                onChange={() => onStickyPaneChange('primary')}
                className="mr-1"
              />
              <span className="text-xs">PRIMARY</span>
            </label>
            <label className="ml-2 flex items-center cursor-pointer">
              <input
                type="radio"
                name="scrollControl"
                value="kjv"
                checked={stickyPane === 'kjv'}
                onChange={() => onStickyPaneChange('kjv')}
                className="mr-1"
              />
              <span className="text-xs">KJV</span>
            </label>
          </div>

          {/* Reset Verse Speech Text */}
          <div className="hidden md:flex ml-2 items-center border-l border-gray-300 pl-2">
            <span className="text-xs text-gray-600"></span>
          </div>

          {/* Touch Scroll Configuration Dropdown */}
          <div className="hidden ml-2 items-center border-l border-gray-300 pl-2 relative">
            <span className="text-xs text-gray-600 mr-1">TOUCH:</span>
            <button
              onClick={() => setShowTouchDropdown(!showTouchDropdown)}
              className="text-xs px-2 py-1 bg-gray-100 hover:bg-gray-200 rounded border flex items-center"
            >
              {touchScrollModes.find(mode => mode.id === touchScrollMode)?.label || 'Disabled'}
              <svg className="w-3 h-3 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            
            {showTouchDropdown && (
              <div className="absolute top-full left-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-50 min-w-48">
                {touchScrollModes.map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => {
                      onTouchScrollModeChange(mode.id);
                      setShowTouchDropdown(false);
                    }}
                    className={`block w-full text-left px-3 py-2 text-xs hover:bg-gray-100 ${
                      touchScrollMode === mode.id ? 'bg-blue-50 text-blue-700' : ''
                    }`}
                  >
                    <div className="font-medium">{mode.label}</div>
                    <div className="text-gray-500">{mode.description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          
          
          {/* Up Arrow Key Button */}
          <div className="hidden md:flex ml-2 items-center border-l border-gray-300 pl-2 flex-nowrap">
            <button
              onClick={() => {
                // Simulate an ArrowUp key press event
                const event = new KeyboardEvent('keydown', {
                  key: 'ArrowUp',
                  code: 'ArrowUp',
                  keyCode: 38,
                  which: 38,
                  bubbles: true,
                  cancelable: true
                });
                document.dispatchEvent(event);
              }}
              className="hidden px-2 py-1 bg-gray-200 hover:bg-gray-300 rounded text-xs font-bold"
              title="Scroll up one line (Up Arrow)"
            >
              ↑
            </button>

            {/* Hidden file input for verse filter */}
            <input
              type="file"
              id="verse_filter_input"
              accept=".txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleVerseFilterFile(e.target.files[0]);
                }
              }}
            />

            {/* Drag-Drop Button for Verse Filter */}
            <button
              onClick={() => document.getElementById('verse_filter_input').click()}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const files = e.dataTransfer.files;
                if (files && files[0]) {
                  handleVerseFilterFile(files[0]);
                }
              }}
              className={`hidden ml-2 px-2 py-1 rounded text-xs font-bold ${
                verseFilterData && verseFilterData.chapters && verseFilterData.chapters[chapter]
                  ? 'bg-green-200 hover:bg-green-300'
                  : filterFileName
                  ? 'bg-yellow-200 hover:bg-yellow-300'
                  : 'bg-gray-200 hover:bg-gray-300'
              }`}
              title={
                verseFilterData && verseFilterData.chapters && verseFilterData.chapters[chapter]
                  ? `Ch ${chapter} has ${verseFilterData.chapters[chapter].length} key verses (${filterFileName})`
                  : filterFileName
                  ? `Filter loaded but no data for Ch ${chapter} (${filterFileName})`
                  : "Upload verse filter file (drag & drop or click)"
              }
            >
              {verseFilterData && verseFilterData.chapters && verseFilterData.chapters[chapter] ? '✓📄' : '📄'}
            </button>

          </div>
          
      </div>
      
      {/* Navigation History Dropdown */}
      {showHistory && navigationHistory.length > 0 && (
        <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-md shadow-lg z-10">
          <div className="p-3 border-b border-gray-200">
            <h3 className="font-medium text-lg">Reading History</h3>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {navigationHistory && [...navigationHistory].reverse().map((item, index) => (
              <button
                key={index}
                onClick={() => {
                  onNavigate(item.book, item.chapter);
                  setShowHistory(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-gray-100 flex items-center justify-between text-base"
              >
                <span>
                  {getBookName(item.book)} {item.chapter}
                </span>
                <span className="text-sm text-gray-500">
                  {getRelativeTime(item.timestamp)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// Helper function to display relative time
const getRelativeTime = (timestamp) => {
  const now = Date.now();
  const diff = now - timestamp;
  
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
};

// Reference collections data (outside component to avoid re-creation)
const referenceCollections = {
  "Rest": `Matthew 11:28-30
2 Corinthians 1:3-4
Psalm 23
Matthew 5:4
Psalm 34:18
Lamentations 3:22-26
John 14:1-3
Romans 8:35, 37-39`,
  "Comfort": `John 3:16
Matthew 4
Lamentations 1
2 Corinthians 1:3-6
Matthew 11:28
John 14:1
Joshua 1:9
Matthew 5:4
Isaiah 61:1-3
John 11:25
1 Corinthians 15:55-58
1 Thessalonians 4:13-18
Psalms 147:3`,
  "Strength": `Exodus 15:1-4
Nehemiah 8:10
Psalm 46:1-3
Psalm 119:28
Proverbs 18:10
Isaiah 40:29-31
Isaiah 41:9-10
2 Corinthians 12:9-10
Ephesians 6:10-11
Philippians 4:11-13`,
  "Anxiety": `Philippians 4:6-7
Isaiah 41:10
Psalm 23:4
1 Peter 5:7
Proverbs 3:5-6
Matthew 6:34`,
  "Faith": `Hebrews 11:1
Romans 10:17
Mark 11:22-24
Matthew 17:20
2 Corinthians 5:7
Galatians 2:20
James 1:6
1 Peter 1:7-9`,
  "Love": `1 Corinthians 13:4-8
John 3:16
Romans 8:38-39
1 John 4:7-8
John 15:12-13
Ephesians 3:17-19
Song of Solomon 8:6-7`,
  "Wisdom": `Proverbs 1:7
James 1:5
Proverbs 3:13-18
Proverbs 9:10
Colossians 2:2-3
Ecclesiastes 7:12
Psalm 111:10`,
  "Worship Soak": `Hebrews 3:4
Romans 1:20
Jeremiah 32:17
Numbers 6:24-26
Genesis 2:3
Romans 11:36
Psalm 121:1-2
Ephesians 2:10
Genesis 1:27
Psalm 33:6
Isaiah 40:28
Ecclesiastes 3:11
Psalm 90:2
Romans 8:19
Psalm 139:13-14
Amos 9:6
John 1:3
Psalm 124:8
Acts 17:28`,
  "Miracles": `Genesis 1:1
Exodus 17:20
Exodus 14:21-22
Deuteronomy 21:34-35
1 Kings 17:21-22
1 Kings 18:36-38
2 Kings 5:14
1 Chronicles 29:11-12
Jeremiah 32:17
Matthew 1:20, 23
Matthew 11:5
Luke 8:24
John 20:31`,
  "Ask": `Jeremiah 33:3
Ecclesiastes 11:5
Proverbs 14:29
Proverbs 4:7
Psalm 32:8
2 Corinthians 4:18
Ephesians 1:17
Proverbs 19:21
1 Thessalonians 5:21-22
Psalm 119:130
Matthew 19:26
Isaiah 55:9
Isaiah 40:28
2 Corinthians 10:3
2 Peter 3:18`,
  "Love and Calling": `Numbers 6:24-26
Proverbs 4:18
Psalm 147:3
Psalm 138:3
Lamentations 3:25
Psalm 33:12
Psalm 122:6
Psalm 48:1
Isaiah 44:21
Psalm 100:5
Psalm 146:5
Isaiah 60:1
Psalm 115:12
Deuteronomy 7:9
Psalm 145:9
Isaiah 54:10
Exodus 23:25
1 Thessalonians 5:24
3 John 1:2`,
  "Obey": `1 Corinthians 6:19-20
Proverbs 3:7
Ecclesiastes 11:10
Proverbs 13:12
Ephesians 5:15-16
Proverbs 27:19
2 Corinthians 5:7
Colossians 3:23-24
Proverbs 21:21
Mark 8:36
Psalm 73:26
1 Peter 3:10
Ecclesiastes 3:1
Psalm 31:3
Proverbs 4:23
Psalm 25:4
Romans 12:2
Psalm 37:7
Psalm 23:6
Proverbs 13:3
Ecclesiastes 7:10
John 7:38
Proverbs 10:17`
};

// Dropbox PKCE OAuth helpers
const DROPBOX_APP_KEY = process.env.REACT_APP_DROPBOX_APP_KEY || '';
const DROPBOX_REDIRECT_URI = window.location.origin;

const generateCodeVerifier = () => {
  const array = new Uint8Array(64);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode(...array))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

const generateCodeChallenge = async (verifier) => {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

const BIBLE_NOUNS = [
  'God','Jesus','Christ','Lord','Spirit','Son','Father','Man',
  'Kingdom','Gospel','Heaven','Faith','Sin','Grace','Love',
  'Life','Death','Cross','Temple','Sabbath','Prophet','Angel',
  'Baptism','Repentance','Prayer','Forgiveness','Glory','Power',
  'Truth','Light','Darkness','Bread','Wine','Water','Fire',
  'Mountain','Sea','Wilderness','Boat','Crowd','Disciples',
  'Pharisees','Scribes','Priest','Simon','Peter','James','John',
  'Andrew','Judas','Pilate','Barabbas','Mary','David','Moses',
  'Elijah','Isaiah','Satan','Demon','Vineyard','Shepherd','Sheep',
  'Seed','Harvest','Fig Tree','Tomb','Stone','Sword','Rooster',
  'Covenant','Commandment','Parable','Miracle','Sign','Voice',
  'Heart','Soul','Eye','Hand','Blood','Body','Garment','Cloak',
  'Net','Fish','Loaves','Salt','Lamp','Door','Key','Crown',
  'Throne','Scripture','Testimony','Mercy','Peace','Joy',
  'Wisdom','Righteousness','Salvation','Resurrection','Passover',
  'Church','Apostle','Tongue','Charity','Marriage','Husband','Wife',
  'Flesh','Law','Circumcision','Abraham','Promise','Blessing',
  'Freedom','Armor','Helmet','Shield','Breastplate','Psalm',
  'Refuge','Rock','Fortress','Enemy','Wicked','Righteous'
];

function extractWordsFromVerses(verses) {
  if (!verses || !verses.length) return BIBLE_NOUNS.slice();
  var text = verses.map(v => typeof v === 'string' ? v : (v.text || v.verse || String(v))).join(' ');
  var found = [];
  for (var i = 0; i < BIBLE_NOUNS.length; i++) {
    var re = new RegExp('\\b' + BIBLE_NOUNS[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    if (re.test(text)) found.push(BIBLE_NOUNS[i]);
  }
  if (found.length < 2) found = BIBLE_NOUNS.slice();
  // Shuffle
  for (var j = found.length - 1; j > 0; j--) {
    var k = Math.floor(Math.random() * (j + 1));
    var tmp = found[j]; found[j] = found[k]; found[k] = tmp;
  }
  var pairs = [];
  var count = Math.min(4, Math.floor(found.length / 2));
  for (var p = 0; p < count; p++) {
    pairs.push([found[p * 2], found[p * 2 + 1]]);
  }
  return pairs;
}

const WordsModal = ({ verses, bookName, chapter, totalChapters, bookAbbrev, rightPaneBibleData, bibleData, onClose }) => {
  const [pairs, setPairs] = useState([]);
  const [selectedChapter, setSelectedChapter] = useState(chapter);
  const timerRef = useRef(null);

  const getVersesForChapter = useCallback((ch) => {
    let v = [];
    if (rightPaneBibleData && bookAbbrev) {
      const rpBook = rightPaneBibleData.find(b => b.abbrev === bookAbbrev);
      if (rpBook && rpBook.chapters[ch - 1]) v = rpBook.chapters[ch - 1];
    }
    if (!v.length && bibleData && bookAbbrev) {
      const bk = bibleData.find(b => b.abbrev === bookAbbrev);
      if (bk && bk.chapters[ch - 1]) v = bk.chapters[ch - 1];
    }
    return v;
  }, [rightPaneBibleData, bibleData, bookAbbrev]);

  const shuffle = useCallback(() => {
    const v = getVersesForChapter(selectedChapter);
    setPairs(extractWordsFromVerses(v));
  }, [selectedChapter, getVersesForChapter]);

  useEffect(() => {
    shuffle();
    timerRef.current = setInterval(shuffle, 10000);
    return () => clearInterval(timerRef.current);
  }, [shuffle]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); shuffle(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose, shuffle]);

  const chapterOptions = [];
  for (let i = 1; i <= totalChapters; i++) {
    chapterOptions.push(<option key={i} value={i}>{bookName} {i}</option>);
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <button
        onClick={onClose}
        style={{ position: 'absolute', top: 20, right: 30, fontSize: 36, color: '#fff', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold', lineHeight: 1 }}
      >
        &times;
      </button>
      <select
        value={selectedChapter}
        onChange={(e) => setSelectedChapter(Number(e.target.value))}
        style={{ width: '80%', maxWidth: 400, padding: '6px 8px', marginBottom: 18, borderRadius: 6, border: '1px solid #555', background: '#222', color: '#fff', fontSize: 14 }}
      >
        {chapterOptions}
      </select>
      {pairs.map((pair, i) => (
        <div key={i} style={{ fontSize: 'clamp(28px, 6vw, 52px)', fontWeight: 'bold', color: '#fff', margin: '18px 0', letterSpacing: 2 }}>
          {pair[0]} <span style={{ color: '#f5c842', margin: '0 12px' }}>&amp;</span> {pair[1]}
        </div>
      ))}
      <button
        onClick={shuffle}
        style={{ marginTop: 18, padding: '8px 22px', fontSize: 16, borderRadius: 6, border: '1px solid #555', background: '#222', color: '#fff', cursor: 'pointer' }}
      >
        Shuffle(→)
      </button>
    </div>
  );
};

// Main component
const BibleApp = () => {
  const [bibleData, setBibleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedBook, setSelectedBook] = useState(null);
  const [selectedChapter, setSelectedChapter] = useState(1);
  const [showBookDropdown, setShowBookDropdown] = useState(false);
  const [showFiguresModal, setShowFiguresModal] = useState(false);
  const [showClassicalModal, setShowClassicalModal] = useState(false);
  const [showChapterAudioModal, setShowChapterAudioModal] = useState(false);
  const [classicalPlaying, setClassicalPlaying] = useState(false);
  const classicalRef = useRef(null);
  const [showYouTubeModal, setShowYouTubeModal] = useState(false);
  const [isYouTubePlaying, setIsYouTubePlaying] = useState(false);
  const [showDramatizedModal, setShowDramatizedModal] = useState(false);
  const [isDramatizedPlaying, setIsDramatizedPlaying] = useState(false);
  const dramatizedModalRef = useRef(null);
  const youtubeModalRef = useRef(null);
  const [ytMode, setYtMode] = useState(() => localStorage.getItem('yt-mode-pref') || 'drm');
  const handleYtModeChange = (newMode) => {
    setYtMode(newMode);
    localStorage.setItem('yt-mode-pref', newMode);
    if (newMode === 'drm') { setShowYouTubeModal(false); setShowDramatizedModal(true); }
    else { setShowDramatizedModal(false); setShowYouTubeModal(true); }
  };
  const [pendingBookSelection, setPendingBookSelection] = useState(null);
  const pendingBookRef = useRef(null);

  // Refs so keyboard handlers always see fresh values without stale closures
  const selectedBookRef = useRef(null);
  const selectedChapterRef = useRef(1);
  useEffect(() => { selectedBookRef.current = selectedBook; }, [selectedBook]);
  useEffect(() => { selectedChapterRef.current = selectedChapter; }, [selectedChapter]);

  // Independent pane 2 book/chapter (for cross-ref navigation)
  const [pane2Book, setPane2Book] = useState(null);
  const [pane2Chapter, setPane2Chapter] = useState(null);
  const pane2BookRef = useRef(null);
  const pane2ChapterRef = useRef(null);
  useEffect(() => { pane2BookRef.current = pane2Book; }, [pane2Book]);
  useEffect(() => { pane2ChapterRef.current = pane2Chapter; }, [pane2Chapter]);
  const [pane2History, setPane2History] = useState([]); // back-navigation stack

  // Reset pane 2 when a new book is selected (so pane 2 follows pane 1 on book changes)
  useEffect(() => {
    setPane2Book(null);
    setPane2Chapter(null);
  }, [selectedBook]);

  // Debug effect to track pendingBookSelection changes
  useEffect(() => {
    console.log('pendingBookSelection state changed to:', pendingBookSelection?.abbrev);
    console.log('Full pendingBookSelection object:', pendingBookSelection);
    pendingBookRef.current = pendingBookSelection;
  }, [pendingBookSelection]);
  const [showCrossRef, setShowCrossRef] = useState(null);
  const [verseModalData, setVerseModalData] = useState(null); // { verseLabel, verseText, bookAbbrev, chapter, verseNumber }
  const [chineseBreakdownData, setChineseBreakdownData] = useState(null); // { bookName, chapter, verseNumber }
  const [memorizeModalData, setMemorizeModalData] = useState(null); // { verseLabel, verseText, bookAbbrev, chapter, verseNumber }
  const [songMemorizeData, setSongMemorizeData] = useState(null); // { sections, songTitle }
  const songFileInputRef = useRef(null);

  // Add refs for the chapter content containers
  const chapterContentRef = useRef(null);
  const kjvContentRef = useRef(null);
  const sidebarScrollRef = useRef(null);
  const isManuallyScrolling = useRef(false);
  const lastPrimaryScrollPos = useRef(0);
  const resetScrollTimerRef = useRef(null);
  const swipeTouchStartX = useRef(null);
  const swipeTouchStartY = useRef(null);
  const reciteTouchStartX = useRef(null);
  const reciteTouchStartY = useRef(null);
  const reciteCardRef = useRef(null);
  const sliderActiveRef = useRef(false);
  const sliderActiveTimerRef = useRef(null);

  // State to track primary reading vs cross-reference viewing
  const [isViewingCrossRef, setIsViewingCrossRef] = useState(false);

  // State for book number input with timeout

  // Bible books order for numeric selection (matches your actual Bible data)
  const bibleBooksCanonical = [
    // Old Testament
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy",
    "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel",
    "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles",
    "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs",
    "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations",
    "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah",
    "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai",
    "Zechariah", "Malachi",
    // New Testament
    "Matthew", "Mark", "Luke", "John", "Acts",
    "Romans", "1 Corinthians", "2 Corinthians", "Galatians",
    "Ephesians", "Philippians", "Colossians", "1 Thessalonians",
    "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus",
    "Philemon", "Hebrews", "James", "1 Peter", "2 Peter",
    "1 John", "2 John", "3 John", "Jude", "Revelation"
  ];

  const [primaryReading, setPrimaryReading] = useState({
    book: null,
    chapter: 1
  });
  
  // Add translation support for left pane
  const [selectedTranslation, setSelectedTranslation] = useState('en_kjv.json');
  const [selectedDropdownTranslation, setSelectedDropdownTranslation] = useState('en_kjv.json');
  
  // Add translation support for right pane (default to CUV)
  const [rightPaneTranslation, setRightPaneTranslation] = useState('zh_cuv.json');
  
  // Store right pane Bible data
  const [rightPaneBibleData, setRightPaneBibleData] = useState(null);
  
  // Add scroll sync mode state
  
  // Add sticky pane control (which pane controls the other)
  const [stickyPane, setStickyPane] = useState('kjv'); // 'primary' or 'kjv'

  // Gloss display control
  const [showGlosses, setShowGlosses] = useState(true);

  // View mode control (side-by-side, interleaved, or interleaved-pd)
  // Toggle buttons are currently hidden — force side-by-side on load so users
  // with a stale 'interleaved' value in localStorage don't get stuck.
  const [viewMode, setViewMode] = useState(() => {
    const stored = localStorage.getItem('bibleAppViewMode');
    if (stored !== 'side-by-side') localStorage.setItem('bibleAppViewMode', 'side-by-side');
    return 'side-by-side';
  });
  useEffect(() => { localStorage.setItem('bibleAppViewMode', viewMode); }, [viewMode]);

  // Pane 2 only mode - hides pane 1, shows only pane 2 at full width
  const [showPane2Only, setShowPane2Only] = useState(() => localStorage.getItem('showPane2Only') === 'true');
  // Blank pane 1 content (keeps pane visible but empties text so Cmd+F skips it)
  const [blankPane1, setBlankPane1] = useState(() => localStorage.getItem('blankPane1') === 'true');
  // Reading guide — horizontal ruler line following mouse
  const [readingGuide, setReadingGuide] = useState(() => localStorage.getItem('readingGuide') === 'true');
  const [rulerHeight, setRulerHeight] = useState(() => parseInt(localStorage.getItem('rulerHeight') || '3', 10));
  const readingGuideRef = useRef(null);
  useEffect(() => {
    if (!readingGuide) return;
    const handler = (e) => {
      if (readingGuideRef.current) readingGuideRef.current.style.top = e.clientY + 'px';
    };
    document.addEventListener('mousemove', handler);
    return () => document.removeEventListener('mousemove', handler);
  }, [readingGuide]);
  // Dual pane page-down mode - clicking either pane scrolls it down
  const [dualPanePD, setDualPanePD] = useState(false);
  // Count clicks at bottom of pane 2 before auto-advancing chapter
  const pane2BottomClickCount = useRef(0);
  // Timestamp of last chapter advance — blocks page-down for 500ms after change
  const pane2ChapterChangedAt = useRef(0);
  // Last clipboard value used for ch:v pane click — prevents re-navigating on repeat clicks
  const lastPaneClickClipboardRef = useRef(null);

  // Grid TTS read mode: 'delimit' (part-by-part click) or 'undelimit' (auto-read all parts with pauses)
  const [gridReadMode, setGridReadMode] = useState(() => localStorage.getItem('bibleAppGridReadMode') || 'delimit');
  const gridReadModeRef = useRef(localStorage.getItem('bibleAppGridReadMode') || 'delimit');
  useEffect(() => { gridReadModeRef.current = gridReadMode; localStorage.setItem('bibleAppGridReadMode', gridReadMode); }, [gridReadMode]);

  // Mobile responsiveness states
  const [showSidebar, setShowSidebar] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [showKJVOnMobile, setShowKJVOnMobile] = useState(true);

  // Font size control (multiplier: 1 = base size)
  const [fontScale, setFontScale] = useState(() => {
    try {
      const stored = localStorage.getItem('bible-font-scale');
      if (stored == null) return 1;
      const n = parseFloat(stored);
      if (isNaN(n)) return 1;
      return Math.min(2, Math.max(0.5, n));
    } catch {
      return 1;
    }
  });
  useEffect(() => {
    try { localStorage.setItem('bible-font-scale', String(fontScale)); } catch {}
  }, [fontScale]);
  
  // Available translations
  const translations = React.useMemo(() => [
    { id: 'en_kjv.json', name: 'English - King James Version (KJV)' },
    { id: 'en_web.json', name: 'English - World English Bible (WEB)' },
    { id: 'zh_cuv_no_space.json', name: 'Chinese - CUV (No Space)' },
    { id: 'es_rvr.json', name: 'Spanish - Reina Valera Revisada (RVR)' },
    { id: 'he_heb_nikkud.json', name: 'Hebrew - With Nikkud (Vowel Points)' },
    { id: 'he_heb_strong.json', name: 'Hebrew - With Strong\'s Numbers' },
    { id: 'fr_apee.json', name: 'French - APEE' },
    { id: 'en_bsb.json', name: 'English - Berean Standard Bible (BSB)' },
    { id: 'en_rhyme.json', name: 'English - Bible Rhyme' },
  ], []);
  
  // Store current position for translation changes
  // Using the state setter directly in useEffect to avoid unused var warning
  const [, setCurrentBookAbbrev] = useState(null);
  
  // Store previous translation for keyboard shortcuts
  // Removed previousTranslation state as it's no longer needed

  // Firebase loading status
  // eslint-disable-next-line no-unused-vars
  const [firebaseLoading, setFirebaseLoading] = useState(false);
  
  // State to track if device is tablet (separate from mobile)
  const [isTabletView, setIsTabletView] = useState(false);
  
  // State to track theme mode: 'light', 'dark', or 'sepia'
  const [themeMode, setThemeMode] = useState('light');
  const isDarkMode = themeMode === 'dark';
  const isSepiaMode = themeMode === 'sepia';
  
  // Feature button visibility toggles — all visible by default
  const allFeatureKeys = [
    'search', 'rhyme', 'storyAudio', 'chpCopy', 'ruler', 'col', 'hymn', 'prompt',
    'nltPsalms', 'plan', 'math', 'figures', 'copyPane2', 'toggleCuv', 'togglePsalms',
    'toggleRhyme', 'cyclePane1', 'clrPane1', 'ref', 'syllable', 'darkMode', 'fontMinus',
    'fontPlus', 'youtube', 'youtubeDramatized', 'lang', 'soaking', 'classical', 'classicalPlay', 'chapterAudio', 'verseSelect', 'panePill',
    'qa', 'quiz', 'words', 'recite', 'cursive', 'breathe', 'repeat', 'pane1Verse', 'snippets', 'goTextR', 'oaiKey',
    'oaiRead', 'kjvRead', 'ttsChpCopy', 'clipboardRef', 'searchNiv', 'pane2Only', 'scriptureWriting', 'outline', 'intro',
    'memorize', 'commentary', 'hints', 'summary', 'rhymeSongs', 'copyChapters'
  ];
  const featureLabels = {
    search: 'Story', rhyme: 'Rhyme', storyAudio: 'Story ▶/⏸', chpCopy: 'Chp📋',
    ruler: '📏 Ruler', col: 'Groupings', hymn: 'Hymn', prompt: 'Prompt',
    nltPsalms: 'NLT(Ps)', plan: 'Plan', math: 'Math', figures: 'Figures',
    copyPane2: 'Copy Pane 2', toggleCuv: 'KJV/CUV', togglePsalms: 'Psalms/Prov',
    toggleRhyme: 'WEB/Rhyme', cyclePane1: '1:cycle', clrPane1: 'clr pane 1',
    ref: 'Ref(e)', syllable: 'Syllable', darkMode: 'Dark/Light', fontMinus: 'Font -',
    fontPlus: 'Font +', youtube: 'YouTube', youtubeDramatized: 'Dramatized', lang: 'Language', soaking: 'Soaking',
    classical: '🎻 Classical-Scriptures', classicalPlay: 'Fast ▶/⏸', chapterAudio: '🎧 Swipe Audio', verseSelect: '☑ Selected verses', panePill: 'Pane 1 | Pane 2 (phone)',
    qa: 'QA', quiz: 'Quiz', words: 'Words(w)', recite: 'Recite', cursive: 'Cursive',
    breathe: 'br_ (Breathe)', repeat: 'Repeat', pane1Verse: 'Pane1 Verse', snippets: 'Snippets', goTextR: 'Go:TextR', oaiKey: 'Key',
    oaiRead: 'Read (OpenAI)', kjvRead: 'Read:KJV', ttsChpCopy: 'TTS Chp📋', clipboardRef: 'ch:v', searchNiv: 'search-.com',
    pane2Only: 'P2 Only', scriptureWriting: 'Scripture Writing', outline: 'Outline(o)', intro: 'Intro', summary: 'Summary(k)',
    memorize: 'Memorize', commentary: 'Commentary', hints: 'Hints', rhymeSongs: '🎤 Songs', copyChapters: 'Copy Chapters (⇧C)'
  };
  const rhymeBooks = [
    { abbrev: 'gn', name: 'Genesis', chapters: 50 },
    { abbrev: 'prv', name: 'Proverbs', chapters: 31 },
    { abbrev: 'mk', name: 'Mark', chapters: 16 },
    { abbrev: 'ec', name: 'Ecclesiastes', chapters: 12 },
    { abbrev: 'et', name: 'Esther', chapters: 10 },
    { abbrev: 'rt', name: 'Ruth', chapters: 4 },
    { abbrev: 'jn', name: 'Jonah', chapters: 4 },
    { abbrev: 'ps', name: 'Psalms', chapters: 150 },
    { abbrev: 'is', name: 'Isaiah', chapters: 66 },
    { abbrev: 'job', name: 'Job', chapters: 42 },
    { abbrev: 'jo', name: 'John', chapters: 21 },
    { abbrev: 'ex', name: 'Exodus', chapters: 40 },
    { abbrev: 'lv', name: 'Leviticus', chapters: 27 },
    { abbrev: 'nm', name: 'Numbers', chapters: 36 },
    { abbrev: 'dt', name: 'Deuteronomy', chapters: 34 },
    { abbrev: 'ob', name: 'Obadiah', chapters: 1 },
    { abbrev: 'jl', name: 'Joel', chapters: 3 },
    { abbrev: 'hg', name: 'Haggai', chapters: 2 },
    { abbrev: 'phm', name: 'Philemon', chapters: 1 },
    { abbrev: 'jd', name: 'Jude', chapters: 1 },
  ];
  // One-line explanations shown under each name in the Toggle Buttons modal (only for buttons whose behaviour is known)
  const featureDescriptions = {
    search: 'Opens the Story / Intro / commentary reader (Esc).',
    rhyme: 'Opens the Rhyme audio player.',
    storyAudio: 'Plays or pauses the Story Time audio for pane 2\'s book.',
    chpCopy: 'Copies the Story Time text for a range of chapters in the current book to the clipboard.',
    ruler: 'Toggles the reading ruler (u) and lets you change its height.',
    col: 'Opens your verse collections.',
    hymn: 'Opens the recommended hymns for this book.',
    rhymeSongs: 'Opens Bible Rhymes — the rhyme chapters rendered as tracks, with lyrics and a player.',
    prompt: 'Not used by any button in the app right now.',
    nltPsalms: 'Opens the current chapter in BibleGateway (NKJV).',
    plan: 'Opens the Bible reading plan.',
    math: 'Opens the Math modal.',
    figures: 'Opens the Figures modal.',
    copyPane2: 'Copies the verses showing in pane 2 to the clipboard.',
    toggleCuv: 'Switches pane 2 between KJV and CUV.',
    togglePsalms: 'Jumps between Psalms and Proverbs.',
    toggleRhyme: 'Switches pane 2 between WEB and Rhyme.',
    cyclePane1: 'Pick which translation pane 1 shows.',
    clrPane1: 'Blanks pane 1 so Cmd+F only searches pane 2; click again to bring it back.',
    ref: 'Go to a Bible reference (e) \u2014 you can paste a BibleGateway link.',
    syllable: 'Shows or hides syllable breaks in pane 2.',
    darkMode: 'Cycles light, sepia and dark themes.',
    fontMinus: 'Makes the text smaller (\u2212) or larger (+).',
    youtube: 'Plays the book overview video (KJV).',
    youtubeDramatized: 'Plays the dramatized audio (NKJV).',
    lang: 'Cycles the language: en, cant, chin, heb, span, fr.',
    soaking: 'Plays or pauses the soaking worship music (s).',
    classical: 'Opens the classical music player.',
    classicalPlay: 'Plays or pauses the classical music.',
    panePill: 'Phone only: the Pane 1 | Pane 2 switch at the start of the navbar.',
    verseSelect: 'Navbar buttons for checked verses: Only On/Off, Save, Load, Clear chapter and Dropbox sign in/out.',
    chapterAudio: 'Opens the swipe audio player (KJV / Story Time): swipe up/down to change source, left/right to change chapter.',
    pane1Verse: 'Shows pane 1\'s translation of the verses you last copied from pane 2.',
    snippets: 'Saves and copies text snippets.',
    clipboardRef: 'Reads a chapter:verse from the clipboard and goes to it.',
    searchNiv: 'Opens search-niv.netlify.app.',
    pane2Only: 'Hides pane 1 so pane 2 fills the screen; click again to restore.',
    scriptureWriting: 'Shows or hides the scripture writing panel.',
    outline: 'Opens the sentence outline of the current chapter (o).',
    intro: 'Opens the book introduction and outline (i).',
    summary: 'Opens the chapter summary — overview plus section breakdown (k).',
    memorize: 'Opens Memorize for the current verse.',
    commentary: 'Opens the commentary for the current verse.',
    hints: 'Opens a cheat sheet of keyboard shortcuts.',
    repeat: 'Paste text and have it read aloud.',
  };
  const [visibleFeatures, setVisibleFeatures] = useState(() => {
    try {
      const saved = localStorage.getItem('bible-visible-features');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.scriptureWriting === undefined) parsed.scriptureWriting = false;
        if (parsed.hints === undefined) parsed.hints = false;
        return parsed;
      }
    } catch (e) {}
    const defaults = Object.fromEntries(allFeatureKeys.map(k => [k, true]));
    defaults.scriptureWriting = false;
    defaults.memorize = false;
    defaults.commentary = false;
    defaults.hints = false;
    return defaults;
  });
  // Which side the single mobile page-down button sits on ('left' | 'right'), remembered across sessions
  const [pageDownSide, setPageDownSide] = useState(() => {
    try { return localStorage.getItem('bible-pagedown-side') === 'left' ? 'left' : 'right'; } catch (e) { return 'right'; }
  });
  const togglePageDownSide = () => setPageDownSide(prev => {
    const next = prev === 'left' ? 'right' : 'left';
    try { localStorage.setItem('bible-pagedown-side', next); } catch (e) { /* ignore */ }
    return next;
  });
  const [showFeatureToggleModal, setShowFeatureToggleModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [shortcutsContent, setShortcutsContent] = useState('');
  const isFeatureVisible = (key) => visibleFeatures[key] !== false;
  // Alphabetical order for the settings lists (ignores leading emoji/symbols and case)
  const featureSortKey = (key) => (featureLabels[key] || key).replace(/^[^A-Za-z0-9]+/, '').toLowerCase();
  const byFeatureLabel = (a, b) => featureSortKey(a).localeCompare(featureSortKey(b));
  const toggleFeature = (key) => {
    setVisibleFeatures(prev => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem('bible-visible-features', JSON.stringify(next));
      return next;
    });
  };

  // Scripture writing textarea text, open state, font size, and left margin
  const [scriptureText, setScriptureText] = useState(() => {
    try { return localStorage.getItem('scripture-writing-text') || ''; } catch (e) { return ''; }
  });
  const [showScriptureWriting, setShowScriptureWriting] = useState(false);
  const [scriptureFontSize, setScriptureFontSize] = useState(() => {
    try { return parseFloat(localStorage.getItem('scripture-font-size')) || 15; } catch (e) { return 15; }
  });
  const [scriptureMargin, setScriptureMargin] = useState(() => {
    try { return parseFloat(localStorage.getItem('scripture-margin')) || 0; } catch (e) { return 0; }
  });

  // State to track speech volume (normal or softer)
  const [speechVolume, setSpeechVolume] = useState('softer');
  
  // State to track Firebase loading toggle
  const [firebaseEnabled, setFirebaseEnabled] = useState(false);
  
  // State to track touch scroll mode
  const [touchScrollMode, setTouchScrollMode] = useState('right-independent');

  // Touch scroll mode options
  const touchScrollModes = [
    { id: 'disabled', label: 'X', description: 'Text selection enabled - no auto-scroll' },
    { id: 'right-only', label: 'R P', description: 'Touch right pane triggers page down' },
    { id: 'both-panes', label: 'Both Panes', description: 'Touch either pane triggers page down' },
    { id: 'right-reduced', label: 'R R', description: 'Touch right pane with smaller scroll' },
    { id: 'right-independent', label: 'R I', description: 'Touch right pane scrolls only right pane (no sync)' }
  ];

  // State for verse filtering from text file
  const [verseFilterData, setVerseFilterData] = useState(null); // Stores parsed verse ranges by chapter
  const [showFilteredVersesOnly, setShowFilteredVersesOnly] = useState(false); // Toggle for showing filtered vs all verses
  const [filterFileName, setFilterFileName] = useState(''); // Name of the uploaded file
  const [allVerseFilters, setAllVerseFilters] = useState(null); // Stores all verse filters from JSON
  const [isManualUpload, setIsManualUpload] = useState(false); // Track if current filter is from manual upload

  // State for reference prompt and collection modal
  const [showRefPrompt, setShowRefPrompt] = useState(false);
  const [showBookNavModal, setShowBookNavModal] = useState(false);
  const [bookNavInput, setBookNavInput] = useState('');
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [expandedCollection, setExpandedCollection] = useState(null);
  const [highlightedVerses, setHighlightedVerses] = useState([]);
  const [lastCollectionClick, setLastCollectionClick] = useState({ collection: null, ref: null });
  const [collectionVersePreview, setCollectionVersePreview] = useState(null); // { ref, text, collection }
  const [collectionFontSize, setCollectionFontSize] = useState(16);
  const [refPromptValue, setRefPromptValue] = useState('');
  const [refHistory, setRefHistory] = useState(() => {
    try { const s = localStorage.getItem('bibleRefHistory'); return s ? JSON.parse(s) : []; } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem('bibleRefHistory', JSON.stringify(refHistory)); } catch {}
  }, [refHistory]);

  // State for Dropbox integration
  const [dropboxAccessToken, setDropboxAccessToken] = useState(null);
  const [showDropboxModal, setShowDropboxModal] = useState(false);
  const [dropboxRefs, setDropboxRefs] = useState([]);
  const [dropboxFiles, setDropboxFiles] = useState([]);
  const [dropboxStatus, setDropboxStatus] = useState('');
  const [dropboxView, setDropboxView] = useState('files'); // 'files' | 'content'
  const [dropboxFolderPath, setDropboxFolderPath] = useState('');

  // State for Notes Modal
  const [showNotesModal, setShowNotesModal] = useState(false);
  // Notes are one JSON document: { version, general: {text, updatedAt}, notes: { "rm": {text, updatedAt}, ... } } (one note per book)
  const [notesData, setNotesData] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('bibleNotesData') || 'null');
      if (cached && typeof cached === 'object') return { version: 1, general: cached.general || { text: '', updatedAt: null }, notes: cached.notes || {} };
    } catch {}
    let legacy = '';
    try { legacy = localStorage.getItem('bibleNotesText') || ''; } catch {}
    return { version: 1, general: { text: legacy, updatedAt: null }, notes: {} };
  });
  const [notesKeyOverride, setNotesKeyOverride] = useState(null); // null = follow the book being read
  const [notesShowJson, setNotesShowJson] = useState(false);
  const [notesFontSize, setNotesFontSize] = useState(() => {
    try { const n = parseInt(localStorage.getItem('bibleNotesFontSize'), 10); return n >= 10 && n <= 40 ? n : 14; } catch { return 14; }
  });
  const changeNotesFontSize = (delta) => setNotesFontSize(prev => {
    const next = Math.min(40, Math.max(10, prev + delta));
    try { localStorage.setItem('bibleNotesFontSize', String(next)); } catch {}
    return next;
  });
  const notesTouchedRef = useRef(new Set()); // note keys edited since the last save/load
  const notesLoadedRef = useRef(false);
  const [notesStatus, setNotesStatus] = useState('');
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesSaveConfirm, setNotesSaveConfirm] = useState(false);

  // State for Text Paste (in Go to Reference modal)
  const [textPasteContent, setTextPasteContent] = useState(() => { try { return localStorage.getItem('bibleRefPasteText') || ''; } catch (e) { return ''; } });
  const [textParsedRefs, setTextParsedRefs] = useState(() => { try { return JSON.parse(localStorage.getItem('bibleRefParsedRefs') || '[]'); } catch (e) { return []; } });
  // Keep whatever was typed/pasted in the Ref(e) modal so it is still there after closing and reopening
  useEffect(() => {
    try {
      if (textPasteContent) localStorage.setItem('bibleRefPasteText', textPasteContent); else localStorage.removeItem('bibleRefPasteText');
      if (textParsedRefs.length) localStorage.setItem('bibleRefParsedRefs', JSON.stringify(textParsedRefs)); else localStorage.removeItem('bibleRefParsedRefs');
    } catch (e) {}
  }, [textPasteContent, textParsedRefs]);
  const [refRegexMode, setRefRegexMode] = useState(() => {
    try { return localStorage.getItem('bibleRefRegexMode') || 'parenthesized'; } catch { return 'parenthesized'; }
  });

  // State for Book Search Modal
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [storyIntroTab, setStoryIntroTab] = useState('story'); // 'story' | 'intro'
  const [showPane2TranslationPicker, setShowPane2TranslationPicker] = useState(false);
  const [showPane1TranslationPicker, setShowPane1TranslationPicker] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLastInfo, setSearchLastInfo] = useState('');
  const [searchTranslation, setSearchTranslation] = useState(() => localStorage.getItem('searchTranslation') || 'KJV');
  const searchDataCacheRef = useRef({});
  const [searchStartRef, setSearchStartRef] = useState('');

  // State for Fill-in-the-Blank Quiz Modal
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [fitbData, setFitbData] = useState(null);
  const [fitbRevealed, setFitbRevealed] = useState({});
  const [quizFontSize, setQuizFontSize] = useState(() => {
    try { const s = localStorage.getItem('quiz-font-size'); const n = parseInt(s); return (!isNaN(n) && n >= 10 && n <= 28) ? n : 14; } catch { return 14; }
  });
  const [quiz2FontSize, setQuiz2FontSize] = useState(() => {
    try { const s = localStorage.getItem('quiz2-font-size'); const n = parseInt(s); return (!isNaN(n) && n >= 10 && n <= 28) ? n : 14; } catch { return 14; }
  });

  // State for Buckets Modal
  const [showBucketsModal, setShowBucketsModal] = useState(false);
  const [bucketIndex, setBucketIndex] = useState(0);
  const [bucketSlider, setBucketSlider] = useState(1);
  const [bucketFontSize, setBucketFontSize] = useState(14);

  // State for Cursive Writing Modal
  const [showCursiveModal, setShowCursiveModal] = useState(false);
  const [cursiveBucketIndex, setCursiveBucketIndex] = useState(0);
  const [cursiveSpeed, setCursiveSpeed] = useState(() => parseInt(localStorage.getItem('cursive-speed') ?? '3'));
  const [cursiveSize, setCursiveSize] = useState(() => parseInt(localStorage.getItem('cursive-size') ?? '52'));
  const [cursiveReveal, setCursiveReveal] = useState(() => parseInt(localStorage.getItem('cursive-reveal') ?? '0'));
  const [cursiveInput, setCursiveInput] = useState('');
  const [cursiveClipboardBuckets, setCursiveClipboardBuckets] = useState(null);
  const [cursiveSource, setCursiveSource] = useState(() => localStorage.getItem('cursive-source') || 'pane2'); // 'story' or 'pane2'
  const [cursiveAuto, setCursiveAuto] = useState(() => localStorage.getItem('cursive-auto') === 'true');
  const [cursiveSlow, setCursiveSlow] = useState(() => localStorage.getItem('cursive-slow') === 'true');
  const [cursiveRepeat, setCursiveRepeat] = useState(() => localStorage.getItem('cursive-repeat') === 'true');
  const cursiveAutoRef = useRef(false);
  cursiveAutoRef.current = cursiveAuto;
  const cursiveRepeatRef = useRef(false);
  cursiveRepeatRef.current = cursiveRepeat;
  const [cursiveSyllables] = useState(true);
  const [showPane2Syllables, setShowPane2Syllables] = useState(() => localStorage.getItem('bible-pane2-syllables') === 'true');
  const hyphRef = useRef(null);
  const cursiveGoToBucketRef = useRef(null);
  const cursiveBucketIndexRef = useRef(0);
  const [showWordsModal, setShowWordsModal] = useState(false);
  const [showQuiz2Modal, setShowQuiz2Modal] = useState(false);
  const [quiz2BucketIndex, setQuiz2BucketIndex] = useState(0);
  const [quiz2RevealCount, setQuiz2RevealCount] = useState(0);
  const [forceSliderVerse, setForceSliderVerse] = useState(null);
  const [sliderAlign, setSliderAlign] = useState(() => {
    try { return localStorage.getItem('recite-slider-align') || 'left'; } catch { return 'left'; }
  });
  const [reciteTtsPlaying, setReciteTtsPlaying] = useState(false);
  const reciteTtsAudioRef = useRef(null);
  const [nltPsalmsData, setNltPsalmsData] = useState(null);

  // Load Hypher for syllable hyphenation
  useEffect(() => {
    if (cursiveSyllables && !hyphRef.current) {
      Promise.all([
        import(/* webpackIgnore: true */ 'https://esm.sh/hypher'),
        import(/* webpackIgnore: true */ 'https://esm.sh/hyphenation.en-us')
      ]).then(([HypherMod, enMod]) => {
        const Hypher = HypherMod.default || HypherMod;
        const english = enMod.default || enMod;
        hyphRef.current = new Hypher(english);
      }).catch(err => console.warn('Failed to load Hypher:', err));
    }
  }, [cursiveSyllables]);

  const syllabifyText = (text) => {
    if (!hyphRef.current || !text) return text;
    return text.replace(/\b([a-zA-Z]+)\b/g, (match) => {
      return hyphRef.current.hyphenate(match).join('\u00B7');
    });
  };

  // State for Breathe Modal
  const [showBreatheModal, setShowBreatheModal] = useState(false);

  // State for copying multiple chapters from Pane 1's book
  const [showCopyChaptersModal, setShowCopyChaptersModal] = useState(false);
  const closeCopyChaptersModal = useCallback(() => setShowCopyChaptersModal(false), []);

  // State for Outline Modal
  const [showOutlineModal, setShowOutlineModal] = useState(false);
  const [showHintsModal, setShowHintsModal] = useState(false);
  const [outlineReturnArmed, setOutlineReturnArmed] = useState(false);
  const [outlinesData, setOutlinesData] = useState(null);
  const [outlinesLoaded, setOutlinesLoaded] = useState(false);

  // State for Bible Intro (now embedded in Story modal as a tab)
  const [introData, setIntroData] = useState(null);
  const [introLoaded, setIntroLoaded] = useState(false);
  const [introToast, setIntroToast] = useState(null); // { text, id }
  const introToastTimerRef = useRef(null);
  const introModalScrollRef = useRef(null);
  const introModalScrollPosRef = useRef(0);
  const introModalScrollBookRef = useRef(null);

  // State for chapter summaries (Sum tab in the Story modal)
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoaded, setSummaryLoaded] = useState(false);
  const summaryModalScrollRef = useRef(null);

  // State for Repeat Modal (paste text and have it read aloud)
  const [showRepeatModal, setShowRepeatModal] = useState(false);
  const [repeatText, setRepeatText] = useState('');
  const [repeatSpeaking, setRepeatSpeaking] = useState(false);

  // State for Pane 1 Verse Modal (show pane 1 translation of last copied pane 2 verses)
  const [showPane1VerseModal, setShowPane1VerseModal] = useState(false);
  const [lastCopiedVerseRange, setLastCopiedVerseRange] = useState(null); // { topVerse, lastVerse }
  const [pane1VerseSpeaking, setPane1VerseSpeaking] = useState(false);

  // State for Snippets Modal (save & copy text snippets)
  const [showSnippetsModal, setShowSnippetsModal] = useState(false);
  const [snippetInput, setSnippetInput] = useState('');
  const [savedSnippets, setSavedSnippets] = useState(() => {
    try { const s = localStorage.getItem('saved-snippets'); return s ? JSON.parse(s) : []; } catch { return []; }
  });
  const [snippetCopiedIdx, setSnippetCopiedIdx] = useState(null);
  useEffect(() => {
    try { localStorage.setItem('saved-snippets', JSON.stringify(savedSnippets)); } catch {}
  }, [savedSnippets]);

  // State for Strong's concordance
  const [strongsIndex, setStrongsIndex] = useState(null);
  const [strongsDictionary, setStrongsDictionary] = useState(null);
  const [strongsConcordance, setStrongsConcordance] = useState(null); // { number: 'H430', refs: [...], def: {...} }

  // State for Book Prompts (from prompts.json)

  // State for Study Questions Modal
  const [showStudyQModal, setShowStudyQModal] = useState(false);
  const [studyQData, setStudyQData] = useState(null);
  const [studyQFontSize, setStudyQFontSize] = useState(14);
  const [studyQRevealed, setStudyQRevealed] = useState({});

  // State for Psalm Hymns Modal
  const [psalmHymnsData, setPsalmHymnsData] = useState(null);
  const [lukeHymnsData, setLukeHymnsData] = useState(null);
  const [showHymnModal, setShowHymnModal] = useState(false);
  const [showRhymeSongsModal, setShowRhymeSongsModal] = useState(false);

  // State for Story Time Modal
  const storytimeScrollRef = useRef(null);
  const [showStorytimeModal, setShowStorytimeModal] = useState(false);
  const [storytimeContent, setStorytimeContent] = useState('');
  const [storytimeFontSize, setStorytimeFontSize] = useState(() => {
    try {
      const stored = localStorage.getItem('storytime-font-size');
      if (stored == null) return 0.9;
      const n = parseFloat(stored);
      if (isNaN(n)) return 0.9;
      return Math.min(2.0, Math.max(0.6, n));
    } catch {
      return 0.9;
    }
  });
  const [storytimeUnavailableMsg, setStorytimeUnavailableMsg] = useState(null);
  const [introFontSize, setIntroFontSize] = useState(13);
  useEffect(() => {
    try { localStorage.setItem('storytime-font-size', String(storytimeFontSize)); } catch {}
  }, [storytimeFontSize]);
  useEffect(() => {
    try { localStorage.setItem('quiz-font-size', String(quizFontSize)); } catch {}
  }, [quizFontSize]);
  useEffect(() => {
    try { localStorage.setItem('quiz2-font-size', String(quiz2FontSize)); } catch {}
  }, [quiz2FontSize]);
  useEffect(() => {
    try { localStorage.setItem('recite-slider-align', sliderAlign); } catch {}
  }, [sliderAlign]);

  // Story Time audio playback (Pentateuch chapter MP3s from Dropbox)
  const storytimeAudioRef = useRef(null);
  const [isStorytimeAudioPlaying, setIsStorytimeAudioPlaying] = useState(false);
  const storytimeTtsRef = useRef(false); // true when system voice TTS is speaking storytime

  // Rhyme audio playback (Bible Rhyme chapter MP3s from Dropbox)
  const rhymeAudioRef = useRef(null);
  const [isRhymeAudioPlaying, setIsRhymeAudioPlaying] = useState(false);
  const [rhymeAutoPlay, setRhymeAutoPlay] = useState(false);
  const rhymeAutoAdvancingRef = useRef(false);
  const [showRhymeModal, setShowRhymeModal] = useState(false);
  const [rhymeModalBook, setRhymeModalBook] = useState('ps');
  const [rhymeModalChapter, setRhymeModalChapter] = useState(1);
  const [rhymeRepeat, setRhymeRepeat] = useState(false);
  const [rhymeCurrentTime, setRhymeCurrentTime] = useState(0);
  const [rhymeDuration, setRhymeDuration] = useState(0);

  // Language sidebar cycle state: null | 'cant' | 'chin' | 'heb' | 'span' | 'fr'
  const [sidebarLang, setSidebarLang] = useState(null);

  // State for Verse Grid TTS Modal
  const [showVerseGrid, setShowVerseGrid] = useState(false);
  const [speakingVerseNumber, setSpeakingVerseNumber] = useState(null);
  const [chineseBibleData, setChineseBibleData] = useState(null);
  const [lastGridVerse, setLastGridVerse] = useState(null);
  const gridSpeechIdRef = useRef(0);
  // Part-by-part reading refs for Chinese grid
  const gridPartPartsRef = useRef([]);
  const gridPartIndexRef = useRef(0);
  const gridPartVerseKeyRef = useRef(null);

  // State for Spanish Verse Grid TTS
  const [showSpanishGrid, setShowSpanishGrid] = useState(false);
  const [spanishBibleData, setSpanishBibleData] = useState(null);
  const [speakingSpanishVerse, setSpeakingSpanishVerse] = useState(null);
  const spanishSpeechIdRef = useRef(0);
  // Part-by-part reading refs for Spanish grid
  const spanishPartPartsRef = useRef([]);
  const spanishPartIndexRef = useRef(0);
  const spanishPartVerseKeyRef = useRef(null);

  // State for Hebrew Verse Grid TTS
  const [showHebrewGrid, setShowHebrewGrid] = useState(false);
  const [hebrewNikkudData, setHebrewNikkudData] = useState(null);
  const [speakingHebrewVerse, setSpeakingHebrewVerse] = useState(null);
  const hebrewSpeechIdRef = useRef(0);
  // Part-by-part reading refs for Hebrew grid
  const hebrewPartPartsRef = useRef([]);
  const hebrewPartIndexRef = useRef(0);
  const hebrewPartVerseKeyRef = useRef(null);

  // State for French Verse Grid TTS
  const [showFrenchGrid, setShowFrenchGrid] = useState(false);
  const [frenchBibleData, setFrenchBibleData] = useState(null);
  const [speakingFrenchVerse, setSpeakingFrenchVerse] = useState(null);
  const frenchSpeechIdRef = useRef(0);
  // Part-by-part reading refs for French grid
  const frenchPartPartsRef = useRef([]);
  const frenchPartIndexRef = useRef(0);
  const frenchPartVerseKeyRef = useRef(null);

  // State for Pane verse TTS (click verse number to read aloud)
  const [speakingPaneVerse, setSpeakingPaneVerse] = useState(null); // verseNumber currently speaking
  const [verseTtsCanto, setVerseTtsCanto] = useState(() => {
    try { return localStorage.getItem('bible-verse-tts-canto') === 'true'; } catch { return false; }
  });

  // TTS selection tooltip
  const TTS_TOOLTIP_LANGS = [
    { key: 'A', label: 'A 粵', lang: 'zh-HK', title: 'Cantonese' },
    { key: 'M', label: 'M 普', lang: 'zh-CN', title: 'Mandarin'  },
    { key: 'E', label: 'E En', lang: 'en-US', title: 'English'   },
    { key: 'P', label: 'P Es', lang: 'es-ES', title: 'Spanish'   },
    { key: 'K', label: 'K 한', lang: 'ko-KR', title: 'Korean'    },
    { key: 'F', label: 'F Fr', lang: 'fr-FR', title: 'French'    },
    { key: 'G', label: 'G Ελ', lang: 'el-GR', title: 'Greek'    },
    { key: 'H', label: 'H עב', lang: 'he-IL', title: 'Hebrew'   },
  ];
  const TTS_TOOLTIP_STORAGE = 'bible-tts-tooltip-visible';
  const [ttsTooltip, setTtsTooltip] = useState(null); // { x, y, text } or null
  const [ttsSettingsOpen, setTtsSettingsOpen] = useState(false);
  const [ttsVisibleLangs, setTtsVisibleLangs] = useState(() => {
    try { return JSON.parse(localStorage.getItem(TTS_TOOLTIP_STORAGE)) || {}; } catch { return {}; }
  });
  const isTtsLangVisible = (key) => !(key in ttsVisibleLangs) || ttsVisibleLangs[key];
  const toggleTtsLang = (key) => {
    setTtsVisibleLangs(prev => {
      const next = { ...prev, [key]: !isTtsLangVisible(key) };
      try { localStorage.setItem(TTS_TOOLTIP_STORAGE, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  // Parse a single Bible reference string like "Psalm 23:4" or "Matthew 11:28-30"
  const parseSingleBibleRef = useCallback((refStr) => {
    const bookNameToAbbrev = {
      // Full names
      'genesis': 'gn', 'exodus': 'ex', 'leviticus': 'lv', 'numbers': 'nm', 'deuteronomy': 'dt',
      'joshua': 'js', 'judges': 'jud', 'ruth': 'rt', '1 samuel': '1sm', '2 samuel': '2sm',
      '1 kings': '1kgs', '2 kings': '2kgs', '1 chronicles': '1ch', '2 chronicles': '2ch',
      'ezra': 'ezr', 'nehemiah': 'ne', 'esther': 'et', 'job': 'job', 'psalm': 'ps', 'psalms': 'ps',
      'proverbs': 'prv', 'ecclesiastes': 'ec', 'song of solomon': 'so', 'isaiah': 'is',
      'jeremiah': 'jr', 'lamentations': 'lm', 'ezekiel': 'ez', 'daniel': 'dn',
      'hosea': 'ho', 'joel': 'jl', 'amos': 'am', 'obadiah': 'ob', 'jonah': 'jn',
      'micah': 'mi', 'nahum': 'na', 'habakkuk': 'hk', 'zephaniah': 'zp', 'haggai': 'hg',
      'zechariah': 'zc', 'malachi': 'ml', 'matthew': 'mt', 'mark': 'mk', 'luke': 'lk',
      'john': 'jo', 'acts': 'act', 'romans': 'rm', '1 corinthians': '1co', '2 corinthians': '2co',
      'galatians': 'gl', 'ephesians': 'eph', 'philippians': 'ph', 'colossians': 'cl',
      '1 thessalonians': '1ts', '2 thessalonians': '2ts', '1 timothy': '1tm', '2 timothy': '2tm',
      'titus': 'tt', 'philemon': 'phm', 'hebrews': 'hb', 'james': 'jm', '1 peter': '1pe',
      '2 peter': '2pe', '1 john': '1jo', '2 john': '2jo', '3 john': '3jo', 'jude': 'jd',
      'revelation': 're',
      // Short abbreviations
      'gen': 'gn', 'exo': 'ex', 'exod': 'ex', 'ex': 'ex', 'lev': 'lv', 'num': 'nm', 'deut': 'dt', 'deu': 'dt',
      'josh': 'js', 'jos': 'js', 'judg': 'jud',
      '1sam': '1sm', '1 sam': '1sm', '2sam': '2sm', '2 sam': '2sm',
      '1kgs': '1kgs', '1 kgs': '1kgs', '2kgs': '2kgs', '2 kgs': '2kgs',
      '1chr': '1ch', '1 chr': '1ch', '2chr': '2ch', '2 chr': '2ch',
      'neh': 'ne', 'est': 'et', 'ps': 'ps', 'psa': 'ps',
      'prov': 'prv', 'pro': 'prv', 'eccl': 'ec', 'ecc': 'ec',
      'song': 'so', 'sos': 'so', 'songs': 'so',
      'isa': 'is', 'jer': 'jr', 'lam': 'lm', 'ezek': 'ez', 'eze': 'ez',
      'dan': 'dn', 'hos': 'ho', 'oba': 'ob', 'ob': 'ob', 'jon': 'jn',
      'mic': 'mi', 'nah': 'na', 'hab': 'hk', 'zeph': 'zp', 'zep': 'zp',
      'hag': 'hg', 'zech': 'zc', 'zec': 'zc', 'mal': 'ml',
      'matt': 'mt', 'mat': 'mt', 'mrk': 'mk', 'mk': 'mk', 'luk': 'lk', 'lk': 'lk',
      'joh': 'jo', 'jn': 'jo', 'rom': 'rm',
      '1cor': '1co', '1 cor': '1co', '2cor': '2co', '2 cor': '2co',
      'gal': 'gl', 'eph': 'eph', 'phil': 'ph', 'php': 'ph', 'col': 'cl',
      '1thess': '1ts', '1 thess': '1ts', '2thess': '2ts', '2 thess': '2ts',
      '1tim': '1tm', '1 tim': '1tm', '2tim': '2tm', '2 tim': '2tm',
      'tit': 'tt', 'phlm': 'phm', 'phm': 'phm', 'heb': 'hb',
      'jas': 'jm', 'jam': 'jm',
      '1pet': '1pe', '1 pet': '1pe', '2pet': '2pe', '2 pet': '2pe',
      '1jn': '1jo', '1 jn': '1jo', '2jn': '2jo', '2 jn': '2jo', '3jn': '3jo', '3 jn': '3jo',
      'rev': 're', 're': 're', 'revelations': 're'
    };

    const trimmed = refStr.trim();
    if (!trimmed) return null;

    // Match patterns like "Matthew 11:28-30" or "Psalm 23" or "1 Corinthians 13:4-8"
    // Trailing "\.?" allows abbreviated forms like "Matt. 1:21" or "Gen. 3:22" (period before the chapter).
    const match = trimmed.match(/^(\d?\s*[A-Za-z]+(?:\s+of\s+[A-Za-z]+)?)\.?\s+(\d+)(?::(.+))?$/i);
    if (match) {
      const bookName = match[1].trim().toLowerCase();
      const chapter = parseInt(match[2]);
      const abbrev = bookNameToAbbrev[bookName];
      if (abbrev) return { abbrev, chapter };
    }

    // Try book name only (no chapter) — default to chapter 1
    // Handles "1 Timothy", "Genesis", "Song of Solomon", etc.
    const bookOnly = trimmed.match(/^(\d?\s*[A-Za-z]+(?:\s+of\s+[A-Za-z]+)?)\.?$/i);
    if (bookOnly) {
      const bookName = bookOnly[1].trim().toLowerCase();
      const abbrev = bookNameToAbbrev[bookName];
      if (abbrev) return { abbrev, chapter: 1 };
    }

    return null;
  }, []);

  // Navigate to a Bible reference string
  const navigateToRef = useCallback((refStr) => {
    const parsed = parseSingleBibleRef(refStr);
    if (!parsed || !bibleData) return;

    const book = bibleData.find(b => b.abbrev === parsed.abbrev);
    if (book) {
      setSelectedBook(book);
      setSelectedChapter(parsed.chapter);
      setPrimaryReading({ book, chapter: parsed.chapter });
      setIsViewingCrossRef(false);
      setHighlightedVerses([]);
      if (chapterContentRef.current) chapterContentRef.current.scrollTop = 0;
      if (kjvContentRef.current) kjvContentRef.current.scrollTop = 0;
      lastPrimaryScrollPos.current = 0;

      // Auto-add to ref history
      setRefHistory(prev => {
        if (prev.length > 0 && prev[prev.length - 1].parsed.abbrev === parsed.abbrev) return prev;
        const label = `${getBookName(parsed.abbrev)} ${parsed.chapter}`;
        return [...prev, { raw: label, parsed: { abbrev: parsed.abbrev, chapter: parsed.chapter } }];
      });
    }
  }, [bibleData, parseSingleBibleRef]);

  // Navigate to a Bible reference and highlight specific verses (for Collections)
  const navigateToRefWithHighlight = useCallback((refStr) => {
    const parsed = parseSingleBibleRef(refStr);
    if (!parsed || !bibleData) return;

    // Parse verse numbers from ref string (e.g., "John 3:16" → [16], "2 Cor 1:3-6" → [3,4,5,6], "Isaiah 61:1-3" → [1,2,3])
    const verseMatch = refStr.trim().match(/:(\d+)(?:\s*[-–]\s*(\d+))?/);
    let verses = [];
    if (verseMatch) {
      const start = parseInt(verseMatch[1]);
      const end = verseMatch[2] ? parseInt(verseMatch[2]) : start;
      for (let v = start; v <= end; v++) verses.push(v);
    }

    const book = bibleData.find(b => b.abbrev === parsed.abbrev);
    if (book) {
      setSelectedBook(book);
      setSelectedChapter(parsed.chapter);
      setPrimaryReading({ book, chapter: parsed.chapter });
      setIsViewingCrossRef(false);
      if (chapterContentRef.current) chapterContentRef.current.scrollTop = 0;
      if (kjvContentRef.current) kjvContentRef.current.scrollTop = 0;
      lastPrimaryScrollPos.current = 0;

      // Auto-add to ref history
      setRefHistory(prev => {
        if (prev.length > 0 && prev[prev.length - 1].parsed.abbrev === parsed.abbrev) return prev;
        const label = `${getBookName(parsed.abbrev)} ${parsed.chapter}`;
        return [...prev, { raw: label, parsed: { abbrev: parsed.abbrev, chapter: parsed.chapter } }];
      });

      // Set highlighted verses
      setHighlightedVerses(verses);

      // Scroll both panes to the first highlighted verse after render (with yellow highlight)
      if (verses.length > 0) {
        const scrollPaneToVerse = (paneRef, elId, attempts = 0) => {
          const el = document.getElementById(elId);
          const pane = paneRef.current;
          if (el && pane) {
            const elRect = el.getBoundingClientRect();
            const paneRect = pane.getBoundingClientRect();
            const offset = elRect.top - paneRect.top + pane.scrollTop - pane.clientHeight / 3;
            pane.scrollTo({ top: offset, behavior: 'smooth' });
            el.style.backgroundColor = '#fef9c3';
            setTimeout(() => { el.style.backgroundColor = ''; }, 3000);
          } else if (attempts < 10) {
            setTimeout(() => scrollPaneToVerse(paneRef, elId, attempts + 1), 150);
          }
        };
        setTimeout(() => {
          scrollPaneToVerse(chapterContentRef, `verse-${verses[0]}`);
          scrollPaneToVerse(kjvContentRef, `right-pane-verse-${verses[0]}`);
        }, 300);
      }
    }
  }, [bibleData, parseSingleBibleRef]);

  // Look up verse text for a reference string (e.g., "Hebrews 11:1-2")
  const getVerseTextForRef = useCallback((refStr) => {
    const parsed = parseSingleBibleRef(refStr);
    if (!parsed || !bibleData) return null;
    const book = bibleData.find(b => b.abbrev === parsed.abbrev);
    if (!book || !book.chapters || !book.chapters[parsed.chapter - 1]) return null;
    const chapterVerses = book.chapters[parsed.chapter - 1];
    const verseMatch = refStr.trim().match(/:(\d+)(?:\s*[-–]\s*(\d+))?/);
    if (!verseMatch) {
      // Whole chapter reference (e.g., "Psalm 23") - show first few verses
      const texts = chapterVerses.slice(0, 3).map((v, i) => {
        const text = typeof v === 'string' ? v : (v.text || v.verse || String(v));
        return `${i + 1} ${text}`;
      });
      return texts.join(' ') + (chapterVerses.length > 3 ? ' ...' : '');
    }
    const start = parseInt(verseMatch[1]);
    const end = verseMatch[2] ? parseInt(verseMatch[2]) : start;
    const texts = [];
    for (let v = start; v <= end; v++) {
      if (chapterVerses[v - 1]) {
        const verse = chapterVerses[v - 1];
        const text = typeof verse === 'string' ? verse : (verse.text || verse.verse || String(verse));
        texts.push(`${v} ${text}`);
      }
    }
    return texts.join(' ') || null;
  }, [bibleData, parseSingleBibleRef]);

  // Extract Bible references from pasted text using a given regex mode ('standard' | 'parenthesized' | 'logos').
  // Shared by the "Find Verses" button so every mode can be tried as a fallback when one comes up empty.
  const extractRefsFromText = useCallback((mode, text) => {
    if (!text) return [];
    const bookNames = '(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs?|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation|Gen|Exo?d?|Lev|Num|Deut?|Josh?|Judg|Sam|Kgs|Chr|Neh|Est|Ps|Psa|Prov?|Eccl?|Song|Isa|Jer|Lam|Ezek?|Dan|Hos|Oba?|Jon|Mic|Nah|Hab|Zeph?|Hag|Zech?|Mal|Matt?|Mrk|Mk|Luk?|Lk|Joh?|Jn|Rom|Cor|Gal|Eph|Phil?|Php|Col|Thess|Tim|Tit|Phlm|Phm|Heb|Jas|Jam|Pet|Re|Rev)';
    // "\\.?" after the book name allows abbreviated + punctuated forms like "Matt. 1:21", "Gen. 3:22 – 24",
    // and "cf. Gen. 3:22 - 24" / "cf Matt. 1:21" (the "cf"/"cf." prefix is simply skipped over by the search).
    const singleRefRegex = new RegExp('\\b(\\d?\\s*' + bookNames + ')\\.?\\s+(\\d+)(?::(\\d+)(?:\\s*[-–]\\s*(\\d+))?)?', 'gi');
    const found = [];
    const seen = new Set();
    if (mode === 'logos') {
      // Logos Wilson Commentary format: line-by-line, implied book carries forward
      // e.g. "Judg. 9:26 1 b\n2 Kings 18:19 1 f\nJob 4:6 2 a\n18:14 1 g"
      // Trailing codes like "1 b", "2 a" are sense/sub-sense annotations to strip
      const lines = text.split('\n');
      let lastBook = '';
      const logosBookRegex = /^(\d?\s*[A-Za-z]+\.?(?:\s+of\s+[A-Za-z]+)?)\s+(\d+):(\d+)/;
      const contRegex = /^(\d+):(\d+)/;
      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine) continue;
        let bookPart = '';
        let chapter = '';
        let verse = '';
        const fullMatch = trimmedLine.match(logosBookRegex);
        if (fullMatch) {
          bookPart = fullMatch[1].replace(/\.$/, '').trim();
          chapter = fullMatch[2];
          verse = fullMatch[3];
          lastBook = bookPart;
        } else {
          const contMatch = trimmedLine.match(contRegex);
          if (contMatch && lastBook) {
            bookPart = lastBook;
            chapter = contMatch[1];
            verse = contMatch[2];
          } else continue;
        }
        const refStr = `${bookPart} ${chapter}:${verse}`;
        const parsed = parseSingleBibleRef(refStr);
        if (parsed) {
          const key = `${parsed.abbrev}_${parsed.chapter}`;
          if (!seen.has(key)) {
            seen.add(key);
            found.push({ raw: refStr, parsed });
          }
        }
      }
    } else if (mode === 'parenthesized') {
      // Find all parenthesized groups, then split by semicolons to get each ref
      const parenRegex = /\(([^)]+)\)/g;
      let pm;
      while ((pm = parenRegex.exec(text)) !== null) {
        const inner = pm[1];
        const parts = inner.split(';');
        for (const part of parts) {
          const trimmed = part.replace(/\*\*/g, '').trim();
          if (!trimmed) continue;
          singleRefRegex.lastIndex = 0;
          const rm = singleRefRegex.exec(trimmed);
          if (rm) {
            const refStr = rm[0].trim();
            const parsed = parseSingleBibleRef(refStr);
            if (parsed && !seen.has(refStr)) {
              seen.add(refStr);
              found.push({ raw: refStr, parsed });
            }
          }
        }
      }
    } else {
      // Standard: word-boundary match across entire text
      let m;
      while ((m = singleRefRegex.exec(text)) !== null) {
        const refStr = m[0].replace(/\*\*/g, '').trim();
        const parsed = parseSingleBibleRef(refStr);
        if (parsed && !seen.has(refStr)) {
          seen.add(refStr);
          found.push({ raw: refStr, parsed });
        }
      }
    }
    return found;
  }, [parseSingleBibleRef]);

  // Load a collection by name - navigates to first reference
  const loadCollection = useCallback((collectionName) => {
    const refs = referenceCollections[collectionName];
    if (!refs) return;
    const lines = refs.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length > 0) {
      navigateToRef(lines[0]);
    }
    setShowCollectionModal(false);
  }, [navigateToRef]);

  // Dropbox OAuth sign-in
  const handleDropboxSignIn = useCallback(async () => {
    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    sessionStorage.setItem('dropbox_code_verifier', verifier);
    const authUrl = `https://www.dropbox.com/oauth2/authorize?client_id=${DROPBOX_APP_KEY}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256&redirect_uri=${encodeURIComponent(DROPBOX_REDIRECT_URI)}&token_access_type=online`;
    window.location.href = authUrl;
  }, []);

  // Parse Dropbox verse file: quoted refs as delimiters
  const parseDropboxVerseFile = useCallback((text) => {
    const refs = [];
    const lines = text.split('\n');
    let currentRef = null;
    let currentDesc = [];

    for (const line of lines) {
      const match = line.match(/^"(.+?)"\s*$/);
      if (match) {
        if (currentRef) {
          refs.push({ ref: currentRef, description: currentDesc.join('\n').trim() });
        }
        currentRef = match[1];
        currentDesc = [];
      } else if (currentRef) {
        currentDesc.push(line);
      }
    }
    if (currentRef) {
      refs.push({ ref: currentRef, description: currentDesc.join('\n').trim() });
    }
    return refs;
  }, []);

  // Load Dropbox folder contents
  const loadDropboxFolder = useCallback(async (path) => {
    if (!dropboxAccessToken) return;
    setDropboxStatus('Loading folder...');
    try {
      const response = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${dropboxAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path: path || '' }),
      });
      if (!response.ok) throw new Error('Failed to list folder');
      const data = await response.json();
      const entries = (data.entries || []).map((entry) => ({
        name: entry.name,
        path: entry.path_lower || entry.path_display,
        isFolder: entry['.tag'] === 'folder',
      }));
      entries.sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      setDropboxFiles(entries);
      setDropboxFolderPath(path || '');
      setDropboxStatus(`${entries.length} items`);
    } catch (error) {
      setDropboxStatus('Error: ' + error.message);
    }
  }, [dropboxAccessToken]);

  // Load and parse a Dropbox .txt file
  const loadDropboxFile = useCallback(async (filePath) => {
    if (!dropboxAccessToken) return;
    setDropboxStatus('Loading file...');
    try {
      const response = await fetch('https://content.dropboxapi.com/2/files/download', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${dropboxAccessToken}`,
          'Dropbox-API-Arg': JSON.stringify({ path: filePath }),
        },
      });
      if (!response.ok) throw new Error('Download failed');
      const text = await response.text();
      const parsed = parseDropboxVerseFile(text);
      setDropboxRefs(parsed);
      setDropboxView('content');
      setDropboxStatus(`${parsed.length} references found`);
    } catch (error) {
      setDropboxStatus('Error: ' + error.message);
    }
  }, [dropboxAccessToken, parseDropboxVerseFile]);

  // Handle DB button click
  const handleDbxClick = useCallback(() => {
    setShowDropboxModal(true);
    if (dropboxAccessToken) {
      loadDropboxFolder('/blob_vercel_replacement/bible');
    }
  }, [dropboxAccessToken, loadDropboxFolder]);

  // Notes live in ONE JSON file on Dropbox, keyed by book abbreviation ("rm"), plus a "general" note.
  const NOTES_PATH = '/vercel/bible_app/notes.json';
  const LEGACY_NOTES_PATH = '/vercel/bible_app/notes.txt'; // old single text file, imported once as the General note
  const currentNotesKey = notesKeyOverride || (selectedBook ? selectedBook.abbrev : 'general');
  const notesLabel = (key) => {
    if (key === 'general') return 'General';
    const i = key.lastIndexOf('-'); // older per-chapter keys like "rm-8" still display sensibly
    return i > 0 && /^\d+$/.test(key.slice(i + 1)) ? `${getBookName(key.slice(0, i))} ${key.slice(i + 1)}` : getBookName(key);
  };
  const currentNote = currentNotesKey === 'general' ? notesData.general : (notesData.notes[currentNotesKey] || { text: '', updatedAt: null });

  const persistNotesCache = (data) => { try { localStorage.setItem('bibleNotesData', JSON.stringify(data)); } catch {} };

  const editNote = (text) => {
    const key = currentNotesKey;
    const entry = { text, updatedAt: new Date().toISOString() };
    notesTouchedRef.current.add(key);
    setNotesData(prev => {
      const next = key === 'general' ? { ...prev, general: entry } : { ...prev, notes: { ...prev.notes, [key]: entry } };
      persistNotesCache(next);
      return next;
    });
  };

  const downloadDropboxText = async (tok, path) => {
    const r = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}`, 'Dropbox-API-Arg': JSON.stringify({ path }) },
    });
    if (r.status === 409) return { missing: true };
    if (r.status === 401) return { expired: true };
    if (!r.ok) throw new Error('Download failed (' + r.status + ')');
    return { text: await r.text() };
  };

  const parseNotesJson = (text) => {
    const d = JSON.parse(text);
    return { version: 1, general: d.general || { text: '', updatedAt: null }, notes: d.notes || {} };
  };

  const loadNotes = useCallback(async (token) => {
    const tok = token || dropboxAccessToken;
    if (!tok) return;
    setNotesLoading(true);
    setNotesStatus('Loading…');
    try {
      const res = await downloadDropboxText(tok, NOTES_PATH);
      if (res.expired) { setDropboxAccessToken(null); setNotesStatus('Session expired — sign in again'); return; }
      let data;
      if (res.missing) {
        // First time: import the old notes.txt (if any) as the General note
        const legacy = await downloadDropboxText(tok, LEGACY_NOTES_PATH);
        data = { version: 1, general: { text: legacy.text || '', updatedAt: legacy.text ? new Date().toISOString() : null }, notes: {} };
        if (legacy.text) notesTouchedRef.current = new Set(['general']);
        setNotesStatus(legacy.text ? 'Imported notes.txt as General — Save to create notes.json' : 'No notes saved yet');
      } else {
        data = parseNotesJson(res.text);
        notesTouchedRef.current = new Set();
        setNotesStatus('');
      }
      setNotesData(data);
      persistNotesCache(data);
      notesLoadedRef.current = true;
    } catch (e) {
      setNotesStatus('Error loading: ' + e.message);
    } finally {
      setNotesLoading(false);
    }
  }, [dropboxAccessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save: re-read the file first and replace only the notes edited here, so other devices' notes are kept
  const saveNotes = useCallback(async () => {
    if (!dropboxAccessToken) return;
    setNotesSaving(true);
    setNotesStatus('Saving…');
    try {
      let remote = { version: 1, general: { text: '', updatedAt: null }, notes: {} };
      const res = await downloadDropboxText(dropboxAccessToken, NOTES_PATH);
      if (res.expired) { setDropboxAccessToken(null); setNotesStatus('Session expired — sign in again'); return; }
      if (!res.missing) remote = parseNotesJson(res.text);
      const merged = { version: 1, general: remote.general, notes: { ...remote.notes } };
      notesTouchedRef.current.forEach((key) => {
        if (key === 'general') { merged.general = notesData.general; return; }
        const local = notesData.notes[key];
        if (local && local.text) merged.notes[key] = local; else delete merged.notes[key];
      });
      // notes never touched here come from Dropbox; notes only known locally (never touched) are dropped
      const r = await fetch('https://content.dropboxapi.com/2/files/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${dropboxAccessToken}`,
          'Dropbox-API-Arg': JSON.stringify({ path: NOTES_PATH, mode: { '.tag': 'overwrite' }, mute: true }),
          'Content-Type': 'application/octet-stream',
        },
        body: JSON.stringify(merged, null, 2),
      });
      if (r.status === 401) { setDropboxAccessToken(null); setNotesStatus('Session expired — sign in again'); return; }
      if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
      notesTouchedRef.current = new Set();
      setNotesData(merged);
      persistNotesCache(merged);
      setNotesStatus('Saved ✓');
      setTimeout(() => setNotesStatus(''), 2500);
    } catch (e) {
      setNotesStatus('Error saving: ' + e.message);
    } finally {
      setNotesSaving(false);
    }
  }, [dropboxAccessToken, notesData]); // eslint-disable-line react-hooks/exhaustive-deps

  const notesJsonText = JSON.stringify(notesData, null, 2);
  const copyNotesJson = async () => {
    try { await navigator.clipboard.writeText(notesJsonText); setNotesStatus('JSON copied ✓'); }
    catch { setNotesStatus('Could not copy — select the text and copy it'); }
    setTimeout(() => setNotesStatus(''), 2500);
  };
  const downloadNotesJson = () => {
    const blob = new Blob([notesJsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'bible_notes.json'; a.click();
    URL.revokeObjectURL(url);
  };

  // Verse checkboxes: selection is { "rm-8": [1, 5, 10] }, held in memory and saved/loaded to Dropbox on demand
  const VERSES_PATH = '/vercel/bible_app/selected_verses.json';
  const [selectedVerses, setSelectedVerses] = useState({});
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedDirty, setSelectedDirty] = useState(false); // changed since last save/load
  const selectedCount = Object.values(selectedVerses).reduce((n, a) => n + a.length, 0);
  // Keyboard cursor over the verse checkboxes (ArrowUp/Down move, Enter toggles); resets on a new chapter
  const [kbVerse, setKbVerse] = useState(null);
  const kbVerseRef = useRef(null);
  useEffect(() => {
    kbVerseRef.current = null;
    setKbVerse(null);
  }, [selectedBook, selectedChapter]);

  const isVerseSelectedFn = (abbrev, chapter, verse) =>
    (selectedVerses[`${abbrev}-${chapter}`] || []).includes(verse);

  const toggleVerseSelected = (abbrev, chapter, verse) => {
    if (!dropboxAccessToken) return; // checkboxes only work while signed in to Dropbox
    const key = `${abbrev}-${chapter}`;
    setSelectedVerses(prev => {
      const cur = prev[key] || [];
      const arr = cur.includes(verse) ? cur.filter(v => v !== verse) : [...cur, verse].sort((a, b) => a - b);
      const next = { ...prev };
      if (arr.length) next[key] = arr; else delete next[key];
      return next;
    });
    setSelectedDirty(true);
  };

  // Uncheck every verse in the chapter currently shown (pane 1)
  const clearSelectedVerses = () => {
    if (!selectedBook) return;
    const key = `${selectedBook.abbrev}-${selectedChapter}`;
    setSelectedVerses(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setSelectedDirty(true);
  };

  const saveSelectedVerses = async () => {
    if (!dropboxAccessToken) { setSelectedStatus('Sign in to Dropbox first'); return; }
    try {
      setSelectedStatus('Saving…');
      const r = await fetch('https://content.dropboxapi.com/2/files/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${dropboxAccessToken}`,
          'Dropbox-API-Arg': JSON.stringify({ path: VERSES_PATH, mode: { '.tag': 'overwrite' }, mute: true }),
          'Content-Type': 'application/octet-stream',
        },
        body: JSON.stringify({ version: 1, savedAt: new Date().toISOString(), selected: selectedVerses }, null, 2),
      });
      if (r.status === 401) { setDropboxAccessToken(null); setSelectedStatus('Session expired — sign in again'); return; }
      if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
      setSelectedDirty(false);
      setSelectedStatus('Saved ✓');
      setTimeout(() => setSelectedStatus(''), 2500);
    } catch (e) {
      setSelectedStatus('Error saving: ' + e.message);
    }
  };

  // Auto-save when the chapter changes (Next/Previous buttons, chapter picker, etc.) if there are unsaved changes
  const lastChapterKeyRef = useRef(null);
  useEffect(() => {
    const key = selectedBook ? `${selectedBook.abbrev}-${selectedChapter}` : null;
    if (lastChapterKeyRef.current !== null && key !== lastChapterKeyRef.current && selectedDirty && dropboxAccessToken) {
      saveSelectedVerses();
    }
    lastChapterKeyRef.current = key;
  }, [selectedBook, selectedChapter]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSelectedVerses = async () => {
    if (!dropboxAccessToken) { setSelectedStatus('Sign in to Dropbox first'); return; }
    try {
      setSelectedStatus('Loading…');
      const r = await fetch('https://content.dropboxapi.com/2/files/download', {
        method: 'POST',
        headers: { Authorization: `Bearer ${dropboxAccessToken}`, 'Dropbox-API-Arg': JSON.stringify({ path: VERSES_PATH }) },
      });
      if (r.status === 401) { setDropboxAccessToken(null); setSelectedStatus('Session expired — sign in again'); return; }
      if (r.status === 409) { setSelectedStatus('No saved selection yet — tick verses and Save'); return; }
      if (!r.ok) throw new Error('Download failed (' + r.status + ')');
      const data = JSON.parse(await r.text());
      setSelectedVerses(data && data.selected ? data.selected : {});
      setSelectedDirty(false);
      setSelectedStatus('Loaded ✓');
      setTimeout(() => setSelectedStatus(''), 2500);
    } catch (e) {
      setSelectedStatus('Error loading: ' + e.message);
    }
  };

  // After signing in (the redirect reloads the page), pull the saved selection automatically
  useEffect(() => {
    if (dropboxAccessToken) loadSelectedVerses();
  }, [dropboxAccessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Best-effort save when the tab is reloaded or closed with unsaved changes
  const unloadStateRef = useRef({});
  unloadStateRef.current = { token: dropboxAccessToken, dirty: selectedDirty, selected: selectedVerses };
  useEffect(() => {
    const onPageHide = () => {
      const { token, dirty, selected } = unloadStateRef.current;
      if (!token || !dirty) return;
      try {
        fetch('https://content.dropboxapi.com/2/files/upload', {
          method: 'POST',
          keepalive: true,
          headers: {
            Authorization: `Bearer ${token}`,
            'Dropbox-API-Arg': JSON.stringify({ path: VERSES_PATH, mode: { '.tag': 'overwrite' }, mute: true }),
            'Content-Type': 'application/octet-stream',
          },
          body: JSON.stringify({ version: 1, savedAt: new Date().toISOString(), selected }, null, 2),
        });
      } catch {}
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Smart button: Dropbox sign-in until signed in, then the Selected-only toggle
  useEffect(() => {
    if (!dropboxAccessToken) setShowSelectedOnly(false);
  }, [dropboxAccessToken]);

  const signOutDropbox = () => {
    setDropboxAccessToken(null);
    setShowSelectedOnly(false);
    setSelectedStatus('');
  };

  // Navbar controls (no modal): sign in, or Selected-only / Save / Load / Clear / Sign out
  const renderVerseSelectNav = () => {
    const phone = isMobileView && !isTabletView;
    const btn = `${phone ? 'px-2 py-1 text-sm' : 'ml-1 px-2 py-0.5 text-xs'} rounded focus:outline-none font-semibold bg-sky-100 text-sky-900 hover:bg-sky-200 whitespace-nowrap`;
    // On phones the buttons sit on their own full-width row that scrolls sideways instead of wrapping
    const wrap = (children) => phone
      ? <span className="flex items-center gap-1 flex-nowrap overflow-x-auto w-full basis-full">{children}</span>
      : <>{children}</>;
    if (!dropboxAccessToken) {
      return wrap(
        <button className={btn} onClick={handleDropboxSignIn} title="Sign in to Dropbox to use selected verses (signing in reloads the page)">
          ☑ {phone ? 'Dropbox' : 'Sign in Dropbox'}
        </button>
      );
    }
    const chapterHasSelection = selectedBook && (selectedVerses[`${selectedBook.abbrev}-${selectedChapter}`] || []).length > 0;
    return wrap(
      <>
        <button
          className={`${phone ? 'px-2 py-1 text-sm' : 'ml-1 px-2 py-0.5 text-xs'} rounded focus:outline-none font-semibold whitespace-nowrap ${showSelectedOnly ? 'bg-sky-500 text-white hover:bg-sky-600' : 'bg-sky-100 text-sky-900 hover:bg-sky-200'}`}
          onClick={() => setShowSelectedOnly(v => !v)}
          title="Show only the checked verses (both panes)"
        >
          {phone ? `☑ ${showSelectedOnly ? 'On' : 'Off'}` : `☑ Only: ${showSelectedOnly ? 'On' : 'Off'}`}
        </button>
        <button className={btn} onClick={saveSelectedVerses} title="Save all checked verses to Dropbox (/vercel/bible_app/selected_verses.json)">
          ☁ Save{selectedDirty ? ' •' : ''}
        </button>
        <button className={btn} onClick={loadSelectedVerses} title="Replace the checked verses with the list saved in Dropbox">
          ☁ Load
        </button>
        {chapterHasSelection && (
          <button className={btn} onClick={clearSelectedVerses} title="Uncheck the verses in this chapter only (saved to Dropbox when you change chapter or click Save)">
            ✕ {phone ? 'Clear' : 'Clear chapter'}
          </button>
        )}
        <button className={btn} onClick={signOutDropbox} title="Forget the Dropbox sign-in on this page">
          {phone ? 'Out' : 'Sign out'}
        </button>
        {selectedStatus && (
          <span className={`ml-1 text-xs whitespace-nowrap ${selectedStatus.includes('Error') ? 'text-red-600' : 'text-gray-500'}`}>{selectedStatus}</span>
        )}
      </>
    );
  };

  const renderSelectedOnlyButton = () => dropboxAccessToken ? (
    <button
      onClick={() => setShowSelectedOnly(v => !v)}
      title="Toggle: show only the checked verses"
      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
      style={showSelectedOnly ? { backgroundColor: '#dbeafe', borderColor: '#3b82f6' } : undefined}
    >
      Selected only: {showSelectedOnly ? 'On' : 'Off'}
    </button>
  ) : (
    <button
      onClick={handleDropboxSignIn}
      title="Sign in to Dropbox to use selected verses (signing in reloads the page)"
      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
    >
      Sign in to Dropbox
    </button>
  );

  const handleNotesOpen = useCallback(() => {
    setNotesKeyOverride(null);
    setShowNotesModal(true);
  }, []);

  // First time the modal is opened after signing in: pull notes.json (never over unsaved edits)
  useEffect(() => {
    if (showNotesModal && dropboxAccessToken && !notesLoadedRef.current && notesTouchedRef.current.size === 0) {
      loadNotes();
    }
  }, [showNotesModal, dropboxAccessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // State to track scroll position for mobile view during translation changes
  // eslint-disable-next-line no-unused-vars
  const [mobileScrollPosition, setMobileScrollPosition] = useState(0);

  // Story Time data
  const [storytimeData, setStorytimeData] = useState(null);

  // Chinese breakdown is fetched per book by ChineseBreakdownModal
  // (public/chinese_breakdown_books/<slug>.json) — no startup download.

  // Load Story Time JSON on startup
  useEffect(() => {
    const loadStorytime = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/storytime.json`);
        if (response.ok) {
          const data = await response.json();
          setStorytimeData(data);
        }
      } catch (error) {
        console.log('No storytime.json found');
      }
    };
    loadStorytime();
  }, []);

  // Load book prompts JSON on startup

  // Load psalm hymns JSON on startup
  useEffect(() => {
    const loadPsalmHymns = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/psalm_hymns.json`);
        if (response.ok) {
          const data = await response.json();
          setPsalmHymnsData(data);
        }
      } catch (error) {
        console.log('No psalm_hymns.json found');
      }
    };
    loadPsalmHymns();
  }, []);

  // Load luke hymns JSON on startup
  useEffect(() => {
    const loadLukeHymns = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/luke_hymns.json`);
        if (response.ok) {
          const data = await response.json();
          setLukeHymnsData(data);
        }
      } catch (error) {
        console.log('No luke_hymns.json found');
      }
    };
    loadLukeHymns();
  }, []);

  // Load outlines JSON lazily on first Outline modal open
  useEffect(() => {
    if (showOutlineModal && !outlinesLoaded) {
      setOutlinesLoaded(true);
      const baseUrl = getBaseUrl();
      fetch(`${baseUrl}/outlines.json`)
        .then(r => r.json())
        .then(data => setOutlinesData(data))
        .catch(() => {});
    }
  }, [showOutlineModal, outlinesLoaded]);

  // Restore the Outline in pane 2 once a Story/Intro/Commentary/Memorize overlay opened
  // from inside it has fully closed. outlineReturnArmed is only ever set true by the
  // onOpenStory/onOpenIntro/onOpenCommentary/onOpenMemorize callbacks passed to
  // <OutlineModal>, so overlays reached any other way — and a manual Outline close via
  // × / Escape — never arm this and are unaffected.
  useEffect(() => {
    if (outlineReturnArmed && !showSearchModal && !verseModalData && !memorizeModalData) {
      setShowOutlineModal(true);
      setOutlineReturnArmed(false);
    }
  }, [showSearchModal, verseModalData, memorizeModalData, outlineReturnArmed]);

  // Load bible intro JSON lazily on first time intro tab is shown in story modal
  useEffect(() => {
    if (showSearchModal && storyIntroTab === 'intro' && !introLoaded) {
      setIntroLoaded(true);
      const baseUrl = getBaseUrl();
      fetch(`${baseUrl}/bible_intro.json`)
        .then(r => r.json())
        .then(data => setIntroData(data))
        .catch(() => {});
    }
  }, [showSearchModal, storyIntroTab, introLoaded]);

  // Load chapter summaries JSON lazily on first time the Sum tab is shown
  useEffect(() => {
    if (showSearchModal && storyIntroTab === 'summary' && !summaryLoaded) {
      setSummaryLoaded(true);
      const baseUrl = getBaseUrl();
      fetch(`${baseUrl}/chapter_summaries.json`)
        .then(r => r.json())
        .then(data => setSummaryData(data))
        .catch(() => {});
    }
  }, [showSearchModal, storyIntroTab, summaryLoaded]);

  // Load verse filters JSON on startup
  useEffect(() => {
    const loadVerseFilters = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/verse_filters.json`);
        if (response.ok) {
          const data = await response.json();
          setAllVerseFilters(data);
          console.log('Loaded verse filters for', Object.keys(data).length, 'books');
        }
      } catch (error) {
        console.log('No verse_filters.json found, using manual upload only');
      }
    };
    loadVerseFilters();
  }, []);

  // Update verse filter when book changes (if JSON filters are loaded)
  useEffect(() => {
    if (!allVerseFilters || !selectedBook) return;

    const bookName = selectedBook.book || getBookName(selectedBook.abbrev);

    // Don't auto-load if user has manually uploaded a filter for this book
    if (isManualUpload) {
      console.log(`Manual upload active, skipping auto-load for ${bookName}`);
      return;
    }

    // Try exact match first
    let filterData = allVerseFilters[bookName];

    // Try variations if no exact match
    if (!filterData) {
      // Try without spaces (1Chronicles, 2Samuel, etc.)
      const noSpaces = bookName.replace(/\s+/g, '');
      filterData = allVerseFilters[noSpaces];
    }

    if (!filterData) {
      // Try with underscore (1_Chronicles, Song_of_Solomon, etc.)
      const withUnderscore = bookName.replace(/\s+/g, '_');
      filterData = allVerseFilters[withUnderscore];
    }

    if (filterData) {
      setVerseFilterData({
        bookName: bookName,
        chapters: filterData
      });
      setFilterFileName('verse_filters.json (auto-loaded)');
      console.log(`Auto-loaded filter for ${bookName}`);
    } else {
      // No filter for this book, clear it only if it was auto-loaded
      setVerseFilterData(null);
      setFilterFileName('');
    }
  }, [selectedBook, allVerseFilters, isManualUpload]);

  // Reset manual upload flag when changing books
  useEffect(() => {
    if (isManualUpload) {
      const currentBookName = selectedBook ? (selectedBook.book || getBookName(selectedBook.abbrev)) : '';
      const uploadedBookName = verseFilterData ? verseFilterData.bookName : '';

      // If we've moved to a different book, reset the manual upload flag
      if (currentBookName !== uploadedBookName) {
        console.log(`Changed from ${uploadedBookName} to ${currentBookName}, resetting manual upload flag`);
        setIsManualUpload(false);
      }
    }
  }, [selectedBook, isManualUpload, verseFilterData]);

  // Load Chinese CUV data for Verse Grid TTS (independent of pane translations)
  useEffect(() => {
    const loadChineseData = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/zh_cuv_no_space.json`);
        if (response.ok) {
          const data = await response.json();
          setChineseBibleData(data);
        }
      } catch (err) {
        console.error('Failed to load Chinese CUV data for verse grid:', err);
      }
    };
    loadChineseData();
  }, []);

  // Handle Dropbox OAuth redirect on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (code) {
      const verifier = sessionStorage.getItem('dropbox_code_verifier');
      if (verifier) {
        const body = new URLSearchParams({
          code,
          grant_type: 'authorization_code',
          client_id: DROPBOX_APP_KEY,
          redirect_uri: DROPBOX_REDIRECT_URI,
          code_verifier: verifier,
        });
        fetch('https://api.dropboxapi.com/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        })
          .then((res) => res.json())
          .then((data) => {
            if (data.access_token) {
              setDropboxAccessToken(data.access_token);
              setDropboxStatus('Signed in');
              sessionStorage.removeItem('dropbox_code_verifier');
              window.history.replaceState({}, document.title, DROPBOX_REDIRECT_URI);
            } else {
              setDropboxStatus('Auth failed: ' + (data.error_description || data.error || 'Unknown'));
            }
          })
          .catch((err) => setDropboxStatus('Auth error: ' + err.message));
      }
    }
  }, []);

  // Deep-link via URL params: ?bookname&chapter[:verse]
  // Mirrors the bibleSearchable.html convention so external apps (e.g. vercel_bible_plan)
  // can link directly into a passage. Waits for bibleData before navigating.
  useEffect(() => {
    if (!bibleData || bibleData.length === 0) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('code')) return; // Dropbox OAuth callback — handled above

    const keys = Array.from(params.keys());
    if (keys.length === 0) return;

    const BOOK_TOKEN_TO_ABBREV = {
      genesis: 'gn', exodus: 'ex', leviticus: 'lv', numbers: 'nm', deuteronomy: 'dt',
      joshua: 'js', judges: 'jud', ruth: 'rt', '1samuel': '1sm', '2samuel': '2sm',
      '1kings': '1kgs', '2kings': '2kgs', '1chronicles': '1ch', '2chronicles': '2ch',
      ezra: 'ezr', nehemiah: 'ne', esther: 'et', job: 'job', psalms: 'ps', psalm: 'ps',
      proverbs: 'prv', ecclesiastes: 'ec', songofsolomon: 'so', songofsongs: 'so', isaiah: 'is',
      jeremiah: 'jr', lamentations: 'lm', ezekiel: 'ez', daniel: 'dn',
      hosea: 'ho', joel: 'jl', amos: 'am', obadiah: 'ob', jonah: 'jn',
      micah: 'mi', nahum: 'na', habakkuk: 'hk', zephaniah: 'zp', haggai: 'hg',
      zechariah: 'zc', malachi: 'ml', matthew: 'mt', mark: 'mk', luke: 'lk',
      john: 'jo', acts: 'act', romans: 'rm', '1corinthians': '1co', '2corinthians': '2co',
      galatians: 'gl', ephesians: 'eph', philippians: 'ph', colossians: 'cl',
      '1thessalonians': '1ts', '2thessalonians': '2ts', '1timothy': '1tm', '2timothy': '2tm',
      titus: 'tt', philemon: 'phm', hebrews: 'hb', james: 'jm', '1peter': '1pe',
      '2peter': '2pe', '1john': '1jo', '2john': '2jo', '3john': '3jo', jude: 'jd',
      revelation: 're',
    };

    const bookToken = keys[0].toLowerCase().replace(/\s+/g, '');
    const abbrev = BOOK_TOKEN_TO_ABBREV[bookToken];
    if (!abbrev) return;

    const book = bibleData.find((b) => b.abbrev === abbrev);
    if (!book) return;

    let chapter = 1;
    let verse = null;
    if (keys[1]) {
      const parts = keys[1].split(':');
      const c = parseInt(parts[0], 10);
      if (!isNaN(c)) chapter = c;
      if (parts[1]) {
        const v = parseInt(parts[1].split('-')[0], 10);
        if (!isNaN(v)) verse = v;
      }
    }
    if (book.chapters && chapter > book.chapters.length) chapter = book.chapters.length;
    if (chapter < 1) chapter = 1;

    setSelectedBook(book);
    setSelectedChapter(chapter);
    setShowCrossRef(null);
    setPrimaryReading({ book, chapter });
    setIsViewingCrossRef(false);
    setPane2Book(null);
    setPane2Chapter(null);
    setPane2History([]);

    window.history.replaceState({}, document.title, window.location.pathname);

    // Show a toast for the landed-on verse/chapter, mirroring BibleGateway's #v-fragment convention
    const landedBookName = book.book || book.abbrev;
    const landedRefLabel = verse != null ? `${landedBookName} ${chapter}:${verse}` : `${landedBookName} ${chapter}`;
    if (introToastTimerRef.current) clearTimeout(introToastTimerRef.current);
    setIntroToast({ text: landedRefLabel, id: Date.now(), label: 'Viewing' });
    introToastTimerRef.current = setTimeout(() => setIntroToast(null), 5000);

    if (verse != null) {
      const tryScroll = (attempts) => {
        if (attempts > 20) return;
        const el = document.getElementById(`right-pane-verse-${verse}`);
        const pane = kjvContentRef.current;
        if (el && pane) {
          const elRect = el.getBoundingClientRect();
          const paneRect = pane.getBoundingClientRect();
          const offset = elRect.top - paneRect.top + pane.scrollTop - pane.clientHeight / 3;
          pane.scrollTo({ top: offset, behavior: 'smooth' });
        } else {
          setTimeout(() => tryScroll(attempts + 1), 200);
        }
      };
      setTimeout(() => tryScroll(0), 400);
    }
  }, [bibleData]);

  // Load Spanish RVR data for Spanish Verse Grid TTS
  useEffect(() => {
    const loadSpanishData = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/es_rvr.json`);
        if (response.ok) {
          const data = await response.json();
          setSpanishBibleData(data);
        }
      } catch (err) {
        console.error('Failed to load Spanish RVR data for verse grid:', err);
      }
    };
    loadSpanishData();
  }, []);

  // Load Hebrew Nikkud data for Hebrew Verse Grid TTS
  useEffect(() => {
    const loadHebrewData = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/he_heb_nikkud.json`);
        if (response.ok) {
          const data = await response.json();
          setHebrewNikkudData(data);
        }
      } catch (err) {
        console.error('Failed to load Hebrew Nikkud data for verse grid:', err);
      }
    };
    loadHebrewData();
  }, []);

  // Load French APEE data for French Verse Grid TTS
  useEffect(() => {
    const loadFrenchData = async () => {
      try {
        const baseUrl = getBaseUrl();
        const response = await fetch(`${baseUrl}/fr_apee.json`);
        if (response.ok) {
          const data = await response.json();
          setFrenchBibleData(data);
        }
      } catch (err) {
        console.error('Failed to load French APEE data for verse grid:', err);
      }
    };
    loadFrenchData();
  }, []);

  // Cancel speech when chapter/book changes while verse grid is open
  useEffect(() => {
    if (showVerseGrid) {
      window.speechSynthesis.cancel();
      setSpeakingVerseNumber(null);
    }
    if (showSpanishGrid) {
      window.speechSynthesis.cancel();
      setSpeakingSpanishVerse(null);
    }
    if (showHebrewGrid) {
      window.speechSynthesis.cancel();
      setSpeakingHebrewVerse(null);
    }
    if (showFrenchGrid) {
      window.speechSynthesis.cancel();
      setSpeakingFrenchVerse(null);
    }
  }, [selectedBook, selectedChapter, showVerseGrid, showSpanishGrid, showHebrewGrid, showFrenchGrid]);

  // Effect to detect mobile and tablet screen sizes and handle sidebar visibility
  useEffect(() => {
    const checkDeviceView = () => {
      // Device width breakpoints — switch to single-pane when window is under 70% of screen width
      const isMobile = window.innerWidth < window.screen.width * 0.7;
      const isTablet = window.innerWidth >= window.screen.width * 0.7 && window.innerWidth < window.screen.width * 0.9;
      
      // Set tablet state
      setIsTabletView(isTablet);
      
      // For mobile view features, we only want phones, not tablets
      setIsMobileView(isMobile);
      
      // Keep sidebar hidden on all devices by default
      setShowSidebar(false);
      
      // Always show both panes in desktop mode
      if (!isMobile && !isTablet) {
        setShowKJVOnMobile(true);
      }
      
      // Show Pane 2 (KJV/BBE) by default on mobile
      if (isMobile) {
        // If a preference is stored in localStorage, use that
        const storedPanePreference = localStorage.getItem('mobilePanePreference');
        if (storedPanePreference) {
          setShowKJVOnMobile(storedPanePreference === 'pane2');
        } else {
          // Default to showing pane 2
          setShowKJVOnMobile(true);
        }
      }
    };
    
    // Initial check
    checkDeviceView();
    
    // Add resize listener
    window.addEventListener('resize', checkDeviceView);
    
    // Cleanup
    return () => window.removeEventListener('resize', checkDeviceView);
  }, []);
  
  // Effect to handle mobile scroll position restoration when the component is fully rendered
  useEffect(() => {
    // Only in mobile view and when the content is loaded
    if (isMobileView && !loading && chapterContentRef?.current) {
      // Try to restore the scroll position one more time after the component has fully rendered
      try {
        const storedScrollPosition = localStorage.getItem('mobileScrollPosition');
        if (storedScrollPosition && parseInt(storedScrollPosition) > 0) {
          const scrollPosition = parseInt(storedScrollPosition);
          console.log("Component rendered, attempting final scroll restore:", scrollPosition);
          
          // Use a slightly longer delay to ensure everything is rendered
          setTimeout(() => {
            // Double check that ref is still valid when the timeout fires
            if (chapterContentRef?.current) {
              chapterContentRef.current.scrollTop = scrollPosition;
              // Only update sync ref if it's initialized
              if (lastPrimaryScrollPos) {
                lastPrimaryScrollPos.current = scrollPosition;
              }
            }
          }, 500);
        }
      } catch (e) {
        console.warn("Error in final scroll position restoration:", e);
      }
    }
  }, [isMobileView, loading]);
  
  // Update current book abbrev when book changes
  useEffect(() => {
    if (selectedBook) {
      setCurrentBookAbbrev(selectedBook.abbrev);
    }
  }, [selectedBook]);

  // Helper function to get book name based on abbreviation
  const getBookName = (abbrev) => {
    const bookNames = {
      'gn': 'Genesis', 'ex': 'Exodus', 'lv': 'Leviticus', 'nm': 'Numbers', 'dt': 'Deuteronomy',
      'js': 'Joshua', 'jud': 'Judges', 'rt': 'Ruth', '1sm': '1 Samuel', '2sm': '2 Samuel',
      '1kgs': '1 Kings', '2kgs': '2 Kings', '1ch': '1 Chronicles', '2ch': '2 Chronicles',
      'ezr': 'Ezra', 'ne': 'Nehemiah', 'et': 'Esther', 'job': 'Job', 'ps': 'Psalms',
      'prv': 'Proverbs', 'ec': 'Ecclesiastes', 'so': 'Song of Solomon', 'is': 'Isaiah',
      'jr': 'Jeremiah', 'lm': 'Lamentations', 'ez': 'Ezekiel', 'dn': 'Daniel',
      'ho': 'Hosea', 'jl': 'Joel', 'am': 'Amos', 'ob': 'Obadiah', 'jn': 'Jonah',
      'mi': 'Micah', 'na': 'Nahum', 'hk': 'Habakkuk', 'zp': 'Zephaniah', 'hg': 'Haggai',
      'zc': 'Zechariah', 'ml': 'Malachi', 'mt': 'Matthew', 'mk': 'Mark', 'lk': 'Luke',
      'jo': 'John', 'act': 'Acts', 'rm': 'Romans', '1co': '1 Corinthians', '2co': '2 Corinthians',
      'gl': 'Galatians', 'eph': 'Ephesians', 'ph': 'Philippians', 'cl': 'Colossians',
      '1ts': '1 Thessalonians', '2ts': '2 Thessalonians', '1tm': '1 Timothy', '2tm': '2 Timothy',
      'tt': 'Titus', 'phm': 'Philemon', 'hb': 'Hebrews', 'jm': 'James', '1pe': '1 Peter',
      '2pe': '2 Peter', '1jo': '1 John', '2jo': '2 John', '3jo': '3 John', 'jd': 'Jude',
      're': 'Revelation',
      // Add mapping for Hebrew Bible abbrevs
      'ge': 'Genesis'
    };
    
    return bookNames[abbrev] || abbrev;
  };

  // Abbreviation to full book name mapping (for prompt matching)
  const abbrevToBookName = {
    'gn': 'Genesis', 'ex': 'Exodus', 'lv': 'Leviticus', 'nm': 'Numbers', 'dt': 'Deuteronomy',
    'js': 'Joshua', 'jud': 'Judges', 'rt': 'Ruth', '1sm': '1 Samuel', '2sm': '2 Samuel',
    '1kgs': '1 Kings', '2kgs': '2 Kings', '1ch': '1 Chronicles', '2ch': '2 Chronicles',
    'ezr': 'Ezra', 'ne': 'Nehemiah', 'et': 'Esther', 'job': 'Job', 'ps': 'Psalms',
    'prv': 'Proverbs', 'ec': 'Ecclesiastes', 'so': 'Song of Solomon', 'is': 'Isaiah',
    'jr': 'Jeremiah', 'lm': 'Lamentations', 'ez': 'Ezekiel', 'dn': 'Daniel',
    'ho': 'Hosea', 'jl': 'Joel', 'am': 'Amos', 'ob': 'Obadiah', 'jn': 'Jonah',
    'mi': 'Micah', 'na': 'Nahum', 'hk': 'Habakkuk', 'zp': 'Zephaniah', 'hg': 'Haggai',
    'zc': 'Zechariah', 'ml': 'Malachi', 'mt': 'Matthew', 'mk': 'Mark', 'lk': 'Luke',
    'jo': 'John', 'act': 'Acts', 'rm': 'Romans', '1co': '1 Corinthians', '2co': '2 Corinthians',
    'gl': 'Galatians', 'eph': 'Ephesians', 'ph': 'Philippians', 'cl': 'Colossians',
    '1ts': '1 Thessalonians', '2ts': '2 Thessalonians', '1tm': '1 Timothy', '2tm': '2 Timothy',
    'tt': 'Titus', 'phm': 'Philemon', 'hb': 'Hebrews', 'jm': 'James', '1pe': '1 Peter',
    '2pe': '2 Peter', '1jo': '1 John', '2jo': '2 John', '3jo': '3 John', 'jd': 'Jude',
    're': 'Revelation', 'ge': 'Genesis'
  };


  // Handle Story Time button click - load story content and open combined modal
  const handleStorytimeButtonClick = useCallback(() => {
    if (!storytimeData || !selectedBook) return;
    const activeBook = pane2Book || selectedBook;
    const activeChapter = pane2Chapter || selectedChapter;
    const bookName = abbrevToBookName[activeBook.abbrev] || activeBook.abbrev;
    const key = `${bookName} ${activeChapter}`;
    const story = storytimeData[key];
    if (story) {
      setStorytimeContent(story);
    }
    setShowSearchModal(true);
    setSearchStartRef('');
  }, [storytimeData, selectedBook, selectedChapter, pane2Book, pane2Chapter]);

  // Auto-load story content when combined modal opens
  const loadStorytimeForCurrent = useCallback((targetBook, targetChapter) => {
    if (!storytimeData || !selectedBook) return;
    const activeBook = targetBook || pane2Book || selectedBook;
    const activeChapter = targetChapter || pane2Chapter || selectedChapter;
    const bookName = abbrevToBookName[activeBook.abbrev] || activeBook.abbrev;
    // Collect all chapters for this book sorted
    const chapters = Object.keys(storytimeData)
      .filter(k => k.startsWith(bookName + ' '))
      .map(k => parseInt(k.slice(bookName.length + 1)))
      .filter(n => !isNaN(n))
      .sort((a, b) => a - b);
    if (chapters.length === 0) { setStorytimeContent(''); return; }
    // Concatenate all chapters with separator markers
    const combined = chapters.map(ch =>
      `\x00CH:${ch}\x00\n${storytimeData[`${bookName} ${ch}`] || ''}`
    ).join('\n\n');
    setStorytimeContent(combined);
    // Scroll to the active chapter after render
    const scrollToChapter = (ch, attempts = 0) => {
      if (!storytimeScrollRef.current) { if (attempts < 10) setTimeout(() => scrollToChapter(ch, attempts + 1), 80); return; }
      const el = document.getElementById(`story-ch-${ch}`);
      if (el) {
        const pane = storytimeScrollRef.current;
        const elRect = el.getBoundingClientRect();
        const paneRect = pane.getBoundingClientRect();
        pane.scrollTop = elRect.top - paneRect.top + pane.scrollTop - 8;
      } else if (attempts < 10) {
        setTimeout(() => scrollToChapter(ch, attempts + 1), 80);
      }
    };
    setTimeout(() => scrollToChapter(activeChapter), 50);
  }, [storytimeData, selectedBook, selectedChapter, pane2Book, pane2Chapter]);

  // Toggle play/pause for the Story Time chapter audio
  const handleStorytimeAudioToggle = useCallback(() => {
    const activeBook = pane2Book || selectedBook;
    const activeChapter = pane2Chapter || selectedChapter;
    if (!activeBook) return;

    // If system TTS is currently speaking, stop it
    if (storytimeTtsRef.current) {
      window.speechSynthesis.cancel();
      storytimeTtsRef.current = false;
      setIsStorytimeAudioPlaying(false);
      return;
    }

    const url = getStorytimeAudioUrl(activeBook.abbrev, activeChapter);
    if (url) {
      // Play Dropbox mp3
      const audio = storytimeAudioRef.current;
      if (!audio) return;
      if (audio.src !== url) audio.src = url;
      if (audio.paused) {
        audio.play().catch(err => console.warn('Story Time audio play failed:', err));
      } else {
        audio.pause();
      }
    } else {
      // Fall back to system voice TTS for the story text
      const bookName = abbrevToBookName[activeBook.abbrev] || activeBook.abbrev;
      const key = `${bookName} ${activeChapter}`;
      const story = storytimeData && storytimeData[key];
      if (!story) {
        setStorytimeUnavailableMsg(`No Story Time available for ${bookName} ${activeChapter}.`);
        return;
      }
      // Strip markdown formatting for cleaner speech
      const cleanText = story
        .replace(/^#+\s+/gm, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/\*(.+?)\*/g, '$1')
        .replace(/_(.+?)_/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^>\s?/gm, '')
        .replace(/^[-*]{3,}\s*$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'en-US';
      utterance.rate = 1;
      utterance.pitch = 1;
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        let voice = voices.find(v => v.lang === 'en-US' && v.name.includes('Google'));
        if (!voice) voice = voices.find(v => v.lang === 'en-US' && (v.name.includes('Enhanced') || v.name.includes('Premium')));
        if (!voice) voice = voices.find(v => v.lang === 'en-US');
        if (voice) utterance.voice = voice;
      }
      utterance.onend = () => { storytimeTtsRef.current = false; setIsStorytimeAudioPlaying(false); };
      utterance.onerror = () => { storytimeTtsRef.current = false; setIsStorytimeAudioPlaying(false); };
      storytimeTtsRef.current = true;
      setIsStorytimeAudioPlaying(true);
      setTimeout(() => window.speechSynthesis.speak(utterance), 50);
    }
  }, [pane2Book, pane2Chapter, selectedBook, selectedChapter, storytimeData]);

  // Toggle play/pause for Rhyme audio
  const handleRhymeAudioToggle = useCallback(() => {
    const activeBook = pane2Book || selectedBook;
    const activeChapter = pane2Chapter || selectedChapter;
    if (!activeBook) return;
    const url = getRhymeAudioUrl(activeBook.abbrev, activeChapter);
    if (!url) return;
    // Auto-switch pane 2 to Bible Rhyme if not already
    if (rightPaneTranslation !== 'en_rhyme.json') {
      setRightPaneTranslation('en_rhyme.json');
      setSelectedDropdownTranslation('en_rhyme.json');
    }
    const audio = rhymeAudioRef.current;
    if (!audio) return;
    if (audio.src !== url) audio.src = url;
    if (audio.paused) {
      audio.play().catch(err => console.warn('Rhyme audio play failed:', err));
    } else {
      audio.pause();
    }
  }, [pane2Book, pane2Chapter, selectedBook, selectedChapter, rightPaneTranslation]);
  const handleRhymeAudioToggleRef = useRef(handleRhymeAudioToggle);
  useEffect(() => { handleRhymeAudioToggleRef.current = handleRhymeAudioToggle; }, [handleRhymeAudioToggle]);

  // TTS handler for clicking a verse number to read the verse aloud
  const handleVerseTts = useCallback((verseNumber, verseText, translationId) => {
    // If already speaking this verse, stop it
    if (speakingPaneVerse === verseNumber) {
      window.speechSynthesis.cancel();
      setSpeakingPaneVerse(null);
      return;
    }
    // Strip any HTML-like tags and Strong's numbers for cleaner speech
    const cleanText = verseText
      .replace(/<[^>]*>/g, '')
      .replace(/\{[^}]*\}/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return;
    window.speechSynthesis.cancel();

    // Determine language from translation
    let langCode = 'en-US';
    let rate = 1;
    if (translationId && translationId.startsWith('zh_')) {
      langCode = verseTtsCanto ? 'zh-HK' : 'zh-CN';
      rate = 0.8;
    } else if (translationId && translationId.startsWith('es_')) {
      langCode = 'es-ES';
      rate = 0.9;
    } else if (translationId && translationId.startsWith('he_')) {
      langCode = 'he-IL';
      rate = 0.8;
    } else if (translationId && translationId.startsWith('fr_')) {
      langCode = 'fr-FR';
      rate = 0.9;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = langCode;
    utterance.rate = rate;
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      let voice = voices.find(v => v.lang === langCode && v.name.includes('Google'));
      if (!voice) voice = voices.find(v => v.lang === langCode && (v.name.includes('Enhanced') || v.name.includes('Premium')));
      if (!voice) voice = voices.find(v => v.lang === langCode);
      if (!voice && langCode === 'zh-HK') voice = voices.find(v => v.lang === 'yue' || v.lang === 'yue-HK' || v.lang.startsWith('yue'));
      if (!voice && langCode.startsWith('zh')) voice = voices.find(v => v.lang.startsWith('zh'));
      if (voice) utterance.voice = voice;
    }
    utterance.onend = () => setSpeakingPaneVerse(null);
    utterance.onerror = () => setSpeakingPaneVerse(null);
    setSpeakingPaneVerse(verseNumber);
    setTimeout(() => window.speechSynthesis.speak(utterance), 50);
  }, [speakingPaneVerse, verseTtsCanto]);

  // TTS tooltip: speak selected text in a given language
  const speakSelectedText = useCallback((text, lang) => {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = lang;
    const rate = lang.startsWith('zh') || lang.startsWith('he') ? 0.8 : lang.startsWith('es') || lang.startsWith('fr') ? 0.9 : 1;
    utt.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      let v = voices.find(vv => vv.lang === lang && vv.name.includes('Google'));
      if (!v) v = voices.find(vv => vv.lang === lang && (vv.name.includes('Enhanced') || vv.name.includes('Premium')));
      if (!v) v = voices.find(vv => vv.lang === lang);
      if (!v && lang === 'zh-HK') v = voices.find(vv => vv.lang.startsWith('yue'));
      if (!v && lang.startsWith('zh')) v = voices.find(vv => vv.lang.startsWith('zh'));
      if (v) utt.voice = v;
    }
    // Chrome bug: speechSynthesis can get stuck in "speaking" state; delay after cancel() to clear it
    setTimeout(() => window.speechSynthesis.speak(utt), 50);
  }, []);

  // TTS tooltip: show on mouseup when text is selected
  useEffect(() => {
    const onMouseUp = (e) => {
      if (e.target.closest && e.target.closest('#bible-tts-tooltip')) return;
      setTimeout(() => {
        const sel = window.getSelection();
        const text = sel ? sel.toString().trim() : '';
        if (!text) { setTtsTooltip(null); setTtsSettingsOpen(false); return; }
        setTtsTooltip({ x: e.clientX, y: e.clientY, text });
      }, 10);
    };
    const onMouseDown = (e) => {
      if (e.target.closest && e.target.closest('#bible-tts-tooltip')) return;
      setTtsTooltip(null);
      setTtsSettingsOpen(false);
    };
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  // Stop audio whenever the active pane 2 book/chapter changes
  useEffect(() => {
    const audio = storytimeAudioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
      audio.currentTime = 0;
    }
    if (storytimeTtsRef.current) {
      window.speechSynthesis.cancel();
      storytimeTtsRef.current = false;
    }
    setIsStorytimeAudioPlaying(false);
    // Cancel pane verse TTS
    if (speakingPaneVerse !== null) {
      window.speechSynthesis.cancel();
      setSpeakingPaneVerse(null);
    }
    // Skip stopping rhyme audio when auto-advancing chapters
    if (rhymeAutoAdvancingRef.current) {
      rhymeAutoAdvancingRef.current = false;
    } else {
      const rhymeAudio = rhymeAudioRef.current;
      if (rhymeAudio && !rhymeAudio.paused) {
        rhymeAudio.pause();
        rhymeAudio.currentTime = 0;
      }
      setIsRhymeAudioPlaying(false);
    }
  }, [pane2Book, pane2Chapter, selectedBook, selectedChapter]);

  // Helper: speak all parts sequentially with 1.5s pauses (for undelimit mode)
  const speakAllParts = (parts, langCode, rate, speechIdRef, setSpeakingState, verseNumber) => {
    const speechId = speechIdRef.current;
    let partIdx = 0;

    const speakNext = () => {
      if (partIdx >= parts.length || speechIdRef.current !== speechId) {
        if (speechIdRef.current === speechId) setSpeakingState(null);
        return;
      }
      const segment = parts[partIdx];
      partIdx += 1;

      const utterance = new SpeechSynthesisUtterance(segment);
      utterance.lang = langCode;
      utterance.rate = rate;
      utterance.pitch = 1;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        let voice = voices.find(v => v.lang === langCode && v.name.includes('Google'));
        if (!voice) voice = voices.find(v => v.lang.startsWith(langCode.split('-')[0]) && (v.name.includes('Enhanced') || v.name.includes('Premium')));
        if (!voice) voice = voices.find(v => v.lang === langCode);
        if (!voice) voice = voices.find(v => v.lang.startsWith(langCode.split('-')[0]));
        if (voice) utterance.voice = voice;
      }

      utterance.onend = () => {
        if (speechIdRef.current !== speechId) return;
        if (partIdx < parts.length) {
          setTimeout(speakNext, 1500);
        } else {
          setSpeakingState(null);
        }
      };
      utterance.onerror = () => { if (speechIdRef.current === speechId) setSpeakingState(null); };
      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  };

  // Speak a verse part-by-part in Mandarin or Cantonese (for Verse Grid sidebar)
  const speakVerseInGrid = (verseNumber, lang = 'mandarin') => {
    if (!chineseBibleData || !primaryReading.book) return;
    const abbrev = primaryReading.book.abbrev;
    const chapterIdx = (primaryReading.chapter || 1) - 1;
    const bookObj = chineseBibleData.find(b => b.abbrev === abbrev);
    if (!bookObj || !bookObj.chapters[chapterIdx]) return;
    const verseText = bookObj.chapters[chapterIdx][verseNumber - 1];
    if (!verseText) return;

    const verseKey = `${abbrev}-${chapterIdx}-${verseNumber}-${lang}`;

    // If verse or lang changed, split into parts and reset
    if (verseKey !== gridPartVerseKeyRef.current || gridPartPartsRef.current.length === 0) {
      const parts = verseText.split(/(?<=[，、。！？；：\n])/).map(s => s.trim()).filter(s => s.length > 0);
      gridPartPartsRef.current = parts.length > 0 ? parts : [verseText];
      gridPartIndexRef.current = 0;
      gridPartVerseKeyRef.current = verseKey;
    }

    const langCode = lang === 'cantonese' ? 'zh-HK' : 'zh-CN';

    window.speechSynthesis.cancel();
    const speechId = ++gridSpeechIdRef.current;
    setSpeakingVerseNumber({ verse: verseNumber, lang });
    setLastGridVerse(verseNumber);

    // Undelimit mode: read all parts with 1.5s pauses
    if (gridReadModeRef.current === 'undelimit') {
      gridPartIndexRef.current = 0;
      setTimeout(() => speakAllParts(gridPartPartsRef.current, langCode, 0.8, gridSpeechIdRef, (val) => setSpeakingVerseNumber(val === null ? null : { verse: verseNumber, lang }), verseNumber), 100);
      return;
    }

    // Delimit mode: one part per click
    if (gridPartIndexRef.current >= gridPartPartsRef.current.length) {
      gridPartIndexRef.current = 0;
    }
    const segment = gridPartPartsRef.current[gridPartIndexRef.current];
    gridPartIndexRef.current += 1;

    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(segment);
      utterance.lang = langCode;
      utterance.rate = 0.8;
      utterance.pitch = 1;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        let voice = voices.find(v => v.lang === langCode && v.name.includes('Google'));
        if (!voice) voice = voices.find(v => v.lang === langCode && (v.name.includes('Enhanced') || v.name.includes('Premium')));
        if (!voice) voice = voices.find(v => v.lang === langCode);
        if (!voice && lang === 'cantonese') voice = voices.find(v => v.lang === 'yue' || v.lang === 'yue-HK' || v.lang.startsWith('yue'));
        if (!voice) voice = voices.find(v => v.lang.startsWith('zh'));
        if (voice) utterance.voice = voice;
      }

      utterance.onend = () => { if (gridSpeechIdRef.current === speechId) setSpeakingVerseNumber(null); };
      utterance.onerror = () => { if (gridSpeechIdRef.current === speechId) setSpeakingVerseNumber(null); };
      window.speechSynthesis.speak(utterance);
    }, 100);
  };

  // Close verse grid and cancel speech
  const closeVerseGrid = () => {
    window.speechSynthesis.cancel();
    setSpeakingVerseNumber(null);
    setShowVerseGrid(false);
  };

  // Speak a verse part-by-part in Spanish (for Spanish Verse Grid sidebar)
  const speakVerseInSpanishGrid = (verseNumber) => {
    if (!spanishBibleData || !primaryReading.book) return;
    const abbrev = primaryReading.book.abbrev;
    const chapterIdx = (primaryReading.chapter || 1) - 1;
    const bookObj = spanishBibleData.find(b => b.abbrev === abbrev);
    if (!bookObj || !bookObj.chapters[chapterIdx]) return;
    const verseText = bookObj.chapters[chapterIdx][verseNumber - 1];
    if (!verseText) return;

    const verseKey = `${abbrev}-${chapterIdx}-${verseNumber}`;

    // If verse changed, split into parts and reset
    if (verseKey !== spanishPartVerseKeyRef.current || spanishPartPartsRef.current.length === 0) {
      const parts = verseText.split(/(?<=[,;:.!?\n])/).map(s => s.trim()).filter(s => s.length > 0);
      spanishPartPartsRef.current = parts.length > 0 ? parts : [verseText];
      spanishPartIndexRef.current = 0;
      spanishPartVerseKeyRef.current = verseKey;
    }

    window.speechSynthesis.cancel();
    const speechId = ++spanishSpeechIdRef.current;
    setSpeakingSpanishVerse(verseNumber);
    setLastGridVerse(verseNumber);

    // Undelimit mode: read all parts with 1.5s pauses
    if (gridReadModeRef.current === 'undelimit') {
      spanishPartIndexRef.current = 0;
      setTimeout(() => speakAllParts(spanishPartPartsRef.current, 'es-ES', 0.9, spanishSpeechIdRef, setSpeakingSpanishVerse, verseNumber), 100);
      return;
    }

    // Delimit mode: one part per click
    if (spanishPartIndexRef.current >= spanishPartPartsRef.current.length) {
      spanishPartIndexRef.current = 0;
    }
    const segment = spanishPartPartsRef.current[spanishPartIndexRef.current];
    spanishPartIndexRef.current += 1;

    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(segment);
      utterance.lang = 'es-ES';
      utterance.rate = 0.9;
      utterance.pitch = 1;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        let voice = voices.find(v => v.lang === 'es-ES' && v.name.includes('Google'));
        if (!voice) voice = voices.find(v => v.lang.startsWith('es') && (v.name.includes('Enhanced') || v.name.includes('Premium')));
        if (!voice) voice = voices.find(v => v.lang === 'es-ES');
        if (!voice) voice = voices.find(v => v.lang.startsWith('es'));
        if (voice) utterance.voice = voice;
      }

      utterance.onend = () => { if (spanishSpeechIdRef.current === speechId) setSpeakingSpanishVerse(null); };
      utterance.onerror = () => { if (spanishSpeechIdRef.current === speechId) setSpeakingSpanishVerse(null); };
      window.speechSynthesis.speak(utterance);
    }, 100);
  };

  // Close Spanish verse grid and cancel speech
  const closeSpanishGrid = () => {
    window.speechSynthesis.cancel();
    setSpeakingSpanishVerse(null);
    setShowSpanishGrid(false);
  };

  // Speak a verse part-by-part in Hebrew (for Hebrew Verse Grid sidebar)
  const speakVerseInHebrewGrid = (verseNumber) => {
    if (!hebrewNikkudData || !primaryReading.book) return;
    const abbrev = primaryReading.book.abbrev;
    const chapterIdx = (primaryReading.chapter || 1) - 1;
    const bookObj = hebrewNikkudData.find(b => b.abbrev === abbrev);
    if (!bookObj || !bookObj.chapters[chapterIdx]) return;
    const verseText = bookObj.chapters[chapterIdx][verseNumber - 1];
    if (!verseText) return;

    const verseKey = `${abbrev}-${chapterIdx}-${verseNumber}`;

    // If verse changed, split into parts and reset
    if (verseKey !== hebrewPartVerseKeyRef.current || hebrewPartPartsRef.current.length === 0) {
      // Split by Hebrew punctuation: sof pasuq (׃), maqaf (־), or spaces between word groups
      const parts = verseText.split(/(?<=[׃\n])/).map(s => s.trim()).filter(s => s.length > 0);
      // If no split points, split by roughly 4-5 words
      if (parts.length <= 1) {
        const words = verseText.split(/\s+/);
        const chunkSize = 4;
        const wordParts = [];
        for (let i = 0; i < words.length; i += chunkSize) {
          wordParts.push(words.slice(i, i + chunkSize).join(' '));
        }
        hebrewPartPartsRef.current = wordParts.length > 0 ? wordParts : [verseText];
      } else {
        hebrewPartPartsRef.current = parts;
      }
      hebrewPartIndexRef.current = 0;
      hebrewPartVerseKeyRef.current = verseKey;
    }

    window.speechSynthesis.cancel();
    const speechId = ++hebrewSpeechIdRef.current;
    setSpeakingHebrewVerse(verseNumber);
    setLastGridVerse(verseNumber);

    // Undelimit mode: read all parts with 1.5s pauses
    if (gridReadModeRef.current === 'undelimit') {
      hebrewPartIndexRef.current = 0;
      setTimeout(() => speakAllParts(hebrewPartPartsRef.current, 'he-IL', 0.5, hebrewSpeechIdRef, setSpeakingHebrewVerse, verseNumber), 100);
      return;
    }

    // Delimit mode: one part per click
    if (hebrewPartIndexRef.current >= hebrewPartPartsRef.current.length) {
      hebrewPartIndexRef.current = 0;
    }
    const segment = hebrewPartPartsRef.current[hebrewPartIndexRef.current];
    hebrewPartIndexRef.current += 1;

    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(segment);
      utterance.lang = 'he-IL';
      utterance.rate = 0.5;
      utterance.pitch = 1;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        let voice = voices.find(v => v.lang === 'he-IL' && v.name.includes('Google'));
        if (!voice) voice = voices.find(v => v.lang.startsWith('he') && (v.name.includes('Enhanced') || v.name.includes('Premium')));
        if (!voice) voice = voices.find(v => v.lang === 'he-IL');
        if (!voice) voice = voices.find(v => v.lang.startsWith('he'));
        if (voice) utterance.voice = voice;
      }

      utterance.onend = () => { if (hebrewSpeechIdRef.current === speechId) setSpeakingHebrewVerse(null); };
      utterance.onerror = () => { if (hebrewSpeechIdRef.current === speechId) setSpeakingHebrewVerse(null); };
      window.speechSynthesis.speak(utterance);
    }, 100);
  };

  // Close Hebrew verse grid and cancel speech
  const closeHebrewGrid = () => {
    window.speechSynthesis.cancel();
    setSpeakingHebrewVerse(null);
    setShowHebrewGrid(false);
  };

  // Speak a verse part-by-part in French (for French Verse Grid sidebar)
  const speakVerseInFrenchGrid = (verseNumber) => {
    if (!frenchBibleData || !primaryReading.book) return;
    const abbrev = primaryReading.book.abbrev;
    const chapterIdx = (primaryReading.chapter || 1) - 1;
    const bookObj = frenchBibleData.find(b => b.abbrev === abbrev);
    if (!bookObj || !bookObj.chapters[chapterIdx]) return;
    const verseText = bookObj.chapters[chapterIdx][verseNumber - 1];
    if (!verseText) return;

    const verseKey = `${abbrev}-${chapterIdx}-${verseNumber}`;

    // If verse changed, split into parts and reset
    if (verseKey !== frenchPartVerseKeyRef.current || frenchPartPartsRef.current.length === 0) {
      const parts = verseText.split(/(?<=[,;:.!?\n])/).map(s => s.trim()).filter(s => s.length > 0);
      frenchPartPartsRef.current = parts.length > 0 ? parts : [verseText];
      frenchPartIndexRef.current = 0;
      frenchPartVerseKeyRef.current = verseKey;
    }

    window.speechSynthesis.cancel();
    const speechId = ++frenchSpeechIdRef.current;
    setSpeakingFrenchVerse(verseNumber);
    setLastGridVerse(verseNumber);

    // Undelimit mode: read all parts with 1.5s pauses
    if (gridReadModeRef.current === 'undelimit') {
      frenchPartIndexRef.current = 0;
      setTimeout(() => speakAllParts(frenchPartPartsRef.current, 'fr-FR', 0.9, frenchSpeechIdRef, setSpeakingFrenchVerse, verseNumber), 100);
      return;
    }

    // Delimit mode: one part per click
    if (frenchPartIndexRef.current >= frenchPartPartsRef.current.length) {
      frenchPartIndexRef.current = 0;
    }
    const segment = frenchPartPartsRef.current[frenchPartIndexRef.current];
    frenchPartIndexRef.current += 1;

    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(segment);
      utterance.lang = 'fr-FR';
      utterance.rate = 0.9;
      utterance.pitch = 1;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        let voice = voices.find(v => v.lang === 'fr-FR' && v.name.includes('Google'));
        if (!voice) voice = voices.find(v => v.lang.startsWith('fr') && (v.name.includes('Enhanced') || v.name.includes('Premium')));
        if (!voice) voice = voices.find(v => v.lang === 'fr-FR');
        if (!voice) voice = voices.find(v => v.lang.startsWith('fr'));
        if (voice) utterance.voice = voice;
      }

      utterance.onend = () => { if (frenchSpeechIdRef.current === speechId) setSpeakingFrenchVerse(null); };
      utterance.onerror = () => { if (frenchSpeechIdRef.current === speechId) setSpeakingFrenchVerse(null); };
      window.speechSynthesis.speak(utterance);
    }, 100);
  };

  // Close French verse grid and cancel speech
  const closeFrenchGrid = () => {
    window.speechSynthesis.cancel();
    setSpeakingFrenchVerse(null);
    setShowFrenchGrid(false);
  };

  // Listen for speakVerseContent events from the pane 2 TTS button
  useEffect(() => {
    const handleSpeakVerseContent = (event) => {
      const { verseNumber, lastVerse, lang } = event.detail;
      if (!verseNumber) return;
      const readMultiple = lastVerse && lastVerse > verseNumber;
      // Force undelimit mode so it reads the full verse
      const prevMode = gridReadModeRef.current;
      gridReadModeRef.current = 'undelimit';
      if (lang === 'en') {
        window.dispatchEvent(new CustomEvent('speakVerseContentEnglish', {
          detail: { verseNumber, readToEnd: readMultiple }
        }));
      } else if (lang === 'cant') {
        speakVerseInGrid(verseNumber, 'cantonese');
      } else if (lang === 'chin') {
        speakVerseInGrid(verseNumber, 'mandarin');
      } else if (lang === 'heb') {
        speakVerseInHebrewGrid(verseNumber);
      } else if (lang === 'span') {
        speakVerseInSpanishGrid(verseNumber);
      } else if (lang === 'fr') {
        speakVerseInFrenchGrid(verseNumber);
      }
      gridReadModeRef.current = prevMode;
    };
    window.addEventListener('speakVerseContent', handleSpeakVerseContent);
    return () => window.removeEventListener('speakVerseContent', handleSpeakVerseContent);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // After TTS finishes reading, scroll pane 2 down one verse so the next TTS click reads the next verse
  useEffect(() => {
    const handleTtsScrollNext = () => {
      const pane = kjvContentRef.current;
      if (!pane) return;
      const paneRect = pane.getBoundingClientRect();
      // Find all verse elements
      const allVerseNums = [];
      let topVerse = null;
      for (let i = 1; i <= 200; i++) {
        const el = document.getElementById(`right-pane-verse-${i}`);
        if (!el) { if (allVerseNums.length > 0 && i - allVerseNums[allVerseNums.length - 1] > 5) break; continue; }
        allVerseNums.push(i);
        if (topVerse === null) {
          const elRect = el.getBoundingClientRect();
          if (elRect.top >= paneRect.top - 5) {
            topVerse = i;
          }
        }
      }
      if (topVerse !== null) {
        const nextVerseNum = allVerseNums.find(n => n > topVerse);
        if (nextVerseNum) {
          const nextEl = document.getElementById(`right-pane-verse-${nextVerseNum}`);
          const nextRect = nextEl.getBoundingClientRect();
          const offset = nextRect.top - paneRect.top + pane.scrollTop;
          pane.scrollTo({ top: offset, behavior: 'smooth' });
        }
      }
    };
    window.addEventListener('ttsScrollNextVerse', handleTtsScrollNext);
    return () => window.removeEventListener('ttsScrollNextVerse', handleTtsScrollNext);
  }, []);

  // Helper function to parse verse filter file
  const parseVerseFilterFile = (fileText) => {
    const lines = fileText.split('\n').map(line => line.trim()).filter(line => line);
    if (lines.length === 0) return null;

    const filterData = {};
    let currentBookName = '';

    lines.forEach(line => {
      // Check if this is a chapter line with two possible formats:
      // Format 1: "Chapter 1: 1-3, 44-46" (from output.txt)
      // Format 2: "Exodus 1: 1, 8-11, 15-16" (from exodus.txt)
      const chapterMatch = line.match(/^Chapter\s+(\d+):\s*(.+)$/i);
      const bookChapterMatch = line.match(/^[A-Za-z]+\s+(\d+):\s*(.+)$/i);

      if (chapterMatch) {
        const chapterNum = parseInt(chapterMatch[1]);
        const versesText = chapterMatch[2];

        // Parse verse ranges (e.g., "1-3, 44-46, 50")
        const verseRanges = versesText.split(',').map(range => range.trim());
        const verses = new Set();

        verseRanges.forEach(range => {
          if (range.includes('-')) {
            // Range like "1-3"
            const [start, end] = range.split('-').map(n => parseInt(n.trim()));
            for (let i = start; i <= end; i++) {
              verses.add(i);
            }
          } else {
            // Single verse like "50"
            verses.add(parseInt(range));
          }
        });

        filterData[chapterNum] = Array.from(verses).sort((a, b) => a - b);
      } else if (bookChapterMatch) {
        // Handle "BookName ChapterNum: verses" format
        const chapterNum = parseInt(bookChapterMatch[1]);
        const versesText = bookChapterMatch[2];

        // Parse verse ranges (e.g., "1-3, 44-46, 50")
        const verseRanges = versesText.split(',').map(range => range.trim());
        const verses = new Set();

        verseRanges.forEach(range => {
          if (range.includes('-')) {
            // Range like "1-3"
            const [start, end] = range.split('-').map(n => parseInt(n.trim()));
            for (let i = start; i <= end; i++) {
              verses.add(i);
            }
          } else {
            // Single verse like "50"
            verses.add(parseInt(range));
          }
        });

        filterData[chapterNum] = Array.from(verses).sort((a, b) => a - b);
      } else if (!line.includes(':') && line.length > 0) {
        // This might be the book name (first non-empty line without colon)
        currentBookName = line;
      }
    });

    return { bookName: currentBookName, chapters: filterData };
  };

  // Handler for drag-drop file upload
  const handleVerseFilterFile = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const parsed = parseVerseFilterFile(text);
      if (parsed && Object.keys(parsed.chapters).length > 0) {
        // Override: Use current book name instead of the one from the file
        const currentBookName = selectedBook ? (selectedBook.book || getBookName(selectedBook.abbrev)) : parsed.bookName;

        setVerseFilterData({
          bookName: currentBookName,
          chapters: parsed.chapters
        });
        setFilterFileName(file.name);
        setIsManualUpload(true); // Mark as manual upload
        setShowFilteredVersesOnly(true); // Automatically enable filtering when file is loaded
        console.log(`Verse filter loaded for ${currentBookName}:`, parsed.chapters);
      } else {
        alert('Could not parse verse filter file. Please check the format.');
      }
    };
    reader.readAsText(file);
  };

  // Add keyboard event handler for translation switching and KJV scrolling
  useEffect(() => {
    // Flag to prevent scroll event feedback loops
    const isManuallyScrollingRef = isManuallyScrolling;

    const handleKeyDown = (e) => {
      // The copy chapters modal handles Escape itself; disable app shortcuts while it is open.
      if (showCopyChaptersModal) return;

      // Cursive modal: Escape restarts, ArrowRight/Left navigates buckets, ArrowDown/Up scrolls output; all other shortcuts disabled
      if (showCursiveModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          const writeBtn = document.querySelector('.cursive-write-btn');
          if (writeBtn) writeBtn.click();
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const delta = e.key === 'ArrowRight' ? 1 : -1;
          if (cursiveGoToBucketRef.current) cursiveGoToBucketRef.current(cursiveBucketIndexRef.current + delta);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const outputScroll = document.querySelector('.cursive-output-scroll');
          if (outputScroll) {
            const pageHeight = outputScroll.clientHeight * 0.9;
            outputScroll.scrollBy({ top: e.key === 'ArrowDown' ? pageHeight : -pageHeight, behavior: 'smooth' });
          }
          const cursiveInput = outputScroll && outputScroll.parentElement && outputScroll.parentElement.querySelector('input[type="text"]');
          if (cursiveInput) cursiveInput.focus();
        } else if (e.key === '[') {
          e.preventDefault();
          const btn = document.querySelector('[data-cursive-source="pane2"]');
          if (btn) btn.click();
        } else if (e.key === ']') {
          e.preventDefault();
          const btn = document.querySelector('[data-cursive-source="story"]');
          if (btn) btn.click();
        } else if (e.key === '.') {
          e.preventDefault();
          const btn = document.querySelector('[data-cursive-next]');
          if (btn) btn.click();
        }
        return;
      }
      // Buckets modal: spacebar = next bucket, shift+space = previous bucket
      if (showBucketsModal && e.key === ' ') {
        e.preventDefault();
        if (e.shiftKey) {
          setBucketIndex(prev => Math.max(0, prev - 1));
        } else {
          setBucketIndex(prev => prev + 1);
        }
        setBucketSlider(1);
        return;
      }
      // Breathe modal: Escape to close
      if (showBreatheModal && e.key === 'Escape') {
        e.preventDefault();
        if (window._breatheInterval) { clearInterval(window._breatheInterval); window._breatheInterval = null; }
        setShowBreatheModal(false);
        return;
      }
      // Outline modal: Escape to close
      if (showOutlineModal && e.key === 'Escape') {
        e.preventDefault();
        setShowOutlineModal(false);
        return;
      }
      // Prevent keycode handling when user is typing in input fields or select dropdowns
      // (a verse checkbox that has focus after a click does not count as typing)
      if ((e.target.tagName === 'INPUT' && !e.target.hasAttribute('data-verse-cb')) || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        return;
      }

      // Shift+C - choose and copy chapters from Pane 1's book (Bible text is always WEB)
      if (e.key === 'C' && !e.metaKey && !e.ctrlKey && !e.altKey && selectedBookRef.current) {
        e.preventDefault();
        setShowCopyChaptersModal(true);
        return;
      }

      // 'w' key - toggle Words noun pairs modal
      if (e.key === 'w' && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal) {
        e.preventDefault();
        setShowWordsModal(prev => !prev);
        return;
      }



      // Backtick - open book navigation modal
      if (e.key === '`' && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal && !showRefPrompt && !showBookNavModal) {
        e.preventDefault();
        setBookNavInput('');
        setShowBookNavModal(true);
        return;
      }

      // Verse checkboxes: ArrowDown/ArrowUp move the cursor, Enter ticks/unticks the verse under it
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') && !e.metaKey && !e.ctrlKey && !e.altKey
        && !showQuiz2Modal && !showQuizModal && !showWordsModal && !showYouTubeModal && !showOutlineModal && !showSearchModal
        && !showBucketsModal && !showBreatheModal && !showNotesModal && !showFeatureToggleModal && !showShortcutsModal
        && !showDropboxModal && !showBookNavModal && !verseModalData && !memorizeModalData && !chineseBreakdownData) {
        const t = e.target;
        const tag = t && t.tagName;
        const typing = t && (tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable || (tag === 'INPUT' && !t.hasAttribute('data-verse-cb')));
        const boxes = (typing || !dropboxAccessToken) ? [] : Array.from(document.querySelectorAll('input[data-verse-cb]')).filter(b => b.offsetParent !== null); // visible ones only (a hidden pane still renders)
        if (boxes.length) {
          const nums = boxes.map(b => Number(b.getAttribute('data-verse-cb'))).sort((a, b) => a - b);
          const cur = kbVerseRef.current;
          if (e.key === 'Enter') {
            const box = boxes.find(b => Number(b.getAttribute('data-verse-cb')) === cur);
            if (cur != null && box) {
              e.preventDefault();
              toggleVerseSelected(box.getAttribute('data-verse-book'), Number(box.getAttribute('data-verse-chapter')), cur);
            }
            return;
          }
          e.preventDefault();
          let next;
          if (cur == null) next = nums[0];
          else if (e.key === 'ArrowDown') next = nums.find(n => n > cur) ?? cur;
          else next = [...nums].reverse().find(n => n < cur) ?? cur;
          if (!nums.includes(next)) next = nums[0];
          kbVerseRef.current = next;
          setKbVerse(next);
          const nextBox = boxes.find(b => Number(b.getAttribute('data-verse-cb')) === next);
          const el = nextBox && nextBox.closest('[id^="verse-"], [id^="right-pane-verse-"]');
          if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return;
        }
      }

      // 'k' key - open Story modal on the chapter Summary tab
      if (e.key === 'k' && !e.metaKey && !e.ctrlKey && !e.altKey && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal && !showRefPrompt && !showOutlineModal) {
        e.preventDefault();
        setStoryIntroTab('summary');
        setShowSearchModal(true);
        setSearchStartRef('');
        return;
      }

      // 'u' key - toggle Outline modal
      if (e.key === 'u' && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal) {
        e.preventDefault();
        setShowOutlineModal(prev => !prev);
        return;
      }

      // 'y' key - toggle active YouTube modal (mode: kjv or drm)
      if (e.key === 'y' && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal) {
        e.preventDefault();
        if (ytMode === 'drm') setShowDramatizedModal(prev => !prev);
        else setShowYouTubeModal(prev => !prev);
        return;
      }

      // 'o' key - toggle "Selected only" (needs Dropbox sign-in, same as the navbar button)
      if (e.key === 'o' && !e.metaKey && !e.ctrlKey && !e.altKey && unloadStateRef.current.token && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal && !showOutlineModal) {
        e.preventDefault();
        setShowSelectedOnly(v => !v);
        return;
      }

      // 'i' key - open Story modal on Intro tab
      if (e.key === 'i' && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal && !showRefPrompt && !showOutlineModal) {
        e.preventDefault();
        const pane = kjvContentRef.current;
        if (pane && selectedBook && selectedChapter) {
          const paneRect = pane.getBoundingClientRect();
          let topVerse = 1;
          for (let i = 1; i <= 200; i++) {
            const el = document.getElementById(`right-pane-verse-${i}`);
            if (!el) break;
            if (el.getBoundingClientRect().bottom > paneRect.top + 40) { topVerse = i; break; }
          }
          const abbrev = selectedBook.abbrev;
          const chapterVerses = getRightPaneChapterVerses(abbrev, selectedChapter);
          const raw = chapterVerses?.[topVerse - 1];
          const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
          const bkName = getBookName(abbrev);
          setMemorizeModalData({
            verseLabel: `${bkName} ${selectedChapter}:${topVerse}`,
            verseText: verseStr,
            bookAbbrev: abbrev,
            chapter: selectedChapter,
            verseNumber: topVerse,
            bookName: bkName,
            chapterVerses,
          });
        }
        return;
      }

      // 't' key - jump the YouTube video (KJV or Dramatized, whichever mode is active) to the start of the chapter being read.
      // Works with the modal closed; does nothing if the video has not been started yet.
      if (e.key === 't' && !e.metaKey && !e.ctrlKey && !e.altKey && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showOutlineModal && !verseModalData && !memorizeModalData && !chineseBreakdownData) {
        const ytRef = ytMode === 'drm' ? dramatizedModalRef : youtubeModalRef;
        if (ytRef.current && ytRef.current.seekToCurrentChapter) {
          e.preventDefault();
          ytRef.current.seekToCurrentChapter();
          return;
        }
      }

      // 'r' key - play/pause the YouTube video (KJV or Dramatized, whichever mode is active); works with the modal closed
      if (e.key === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showOutlineModal && !verseModalData && !memorizeModalData && !chineseBreakdownData) {
        const ytRef = ytMode === 'drm' ? dramatizedModalRef : youtubeModalRef;
        if (ytRef.current && ytRef.current.togglePlayPause) {
          e.preventDefault();
          ytRef.current.togglePlayPause();
          return;
        }
      }

      // 'm' or 'c' key - open Verse Commentary modal for topmost visible verse in right pane
      if ((e.key === 'm' || (e.key === 'c' && !e.metaKey && !e.ctrlKey && !e.altKey)) && !showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal && !showOutlineModal) {
        e.preventDefault();
        const pane = kjvContentRef.current;
        if (pane) {
          const paneRect = pane.getBoundingClientRect();
          let topVerse = 1;
          for (let i = 1; i <= 200; i++) {
            const el = document.getElementById(`right-pane-verse-${i}`);
            if (!el) break;
            const elRect = el.getBoundingClientRect();
            if (elRect.bottom > paneRect.top + 40) { topVerse = i; break; }
          }
          window.dispatchEvent(new CustomEvent('openVerseCommentaryAtVerse', { detail: { verseNumber: topVerse } }));
        }
        return;
      }

      // 'x' key - scroll down one line at a time in KJV pane (like 'z' but just one line)
      if (e.key === 'x' && kjvContentRef.current) {
        
        // Set the flag to prevent feedback loops
        isManuallyScrollingRef.current = true;

        try {
          // Get KJV pane reference
          const kjvPane = kjvContentRef.current;
          
          // Calculate line height - using verse element height as reference
          // Default to a reasonable line height if we can't find a verse element
          const lineHeight = 60; // Default is 60px (reasonable for text-2xl)
          
          // Scroll KJV pane down by one line
          const kjvNewPosition = kjvPane.scrollTop + lineHeight;
          const kjvMaxScroll = kjvPane.scrollHeight - kjvPane.clientHeight;
          kjvPane.scrollTop = Math.min(kjvMaxScroll, kjvNewPosition);

          // In mobile view, we can skip synchronizing with primary pane
          if (!isMobileView && chapterContentRef.current) {
            const primaryPane = chapterContentRef.current;

            // Calculate new scroll percentage of KJV after scrolling
            const newKjvScrollPercentage = kjvPane.scrollTop /
              (kjvPane.scrollHeight - kjvPane.clientHeight || 1);

            // Apply the same percentage to primary pane
            primaryPane.scrollTop = newKjvScrollPercentage *
              (primaryPane.scrollHeight - primaryPane.clientHeight || 1);

            // Update last scroll position for sync algorithm
            lastPrimaryScrollPos.current = primaryPane.scrollTop;
          }

          e.preventDefault();
        } catch (error) {
          console.error("Error during keyboard scroll:", error);
        } finally {
          // Reset the flag
          setTimeout(() => {
            isManuallyScrollingRef.current = false;
          }, 50);
        }
      }
      // Arrow keys scroll the Story/Intro tab when the story modal is open
      else if (showSearchModal && storyIntroTab === 'story' && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && storytimeScrollRef.current) {
        e.preventDefault();
        const step = storytimeScrollRef.current.clientHeight * 0.8;
        storytimeScrollRef.current.scrollBy({ top: e.key === 'ArrowDown' ? step : -step, behavior: 'smooth' });
        return;
      }
      else if (showSearchModal && storyIntroTab === 'intro' && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && introModalScrollRef.current) {
        e.preventDefault();
        const step = introModalScrollRef.current.clientHeight * 0.35;
        introModalScrollRef.current.scrollBy({ top: e.key === 'ArrowDown' ? step : -step, behavior: 'smooth' });
        return;
      }
      else if (showSearchModal && storyIntroTab === 'summary' && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && summaryModalScrollRef.current) {
        e.preventDefault();
        const step = summaryModalScrollRef.current.clientHeight * 0.35;
        summaryModalScrollRef.current.scrollBy({ top: e.key === 'ArrowDown' ? step : -step, behavior: 'smooth' });
        return;
      }

      // Up Arrow - scroll up one line at a time in KJV pane (opposite of 'x' key)
      else if ((e.key === 'ArrowUp' || e.key === 'a') && kjvContentRef.current && !showQuiz2Modal && !showYouTubeModal && !showOutlineModal && !showSearchModal && !verseModalData && !memorizeModalData && !chineseBreakdownData) {
        
        // Set the flag to prevent feedback loops
        isManuallyScrollingRef.current = true;

        try {
          // Get KJV pane reference
          const kjvPane = kjvContentRef.current;
          
          // Calculate line height - using verse element height as reference
          // Default to a reasonable line height if we can't find a verse element
          const lineHeight = 60; // Default is 60px (reasonable for text-2xl)
          
          // Scroll KJV pane up by one line
          const kjvNewPosition = kjvPane.scrollTop - lineHeight;
          kjvPane.scrollTop = Math.max(0, kjvNewPosition); // Ensure we don't scroll past the top

          // In mobile view, we can skip synchronizing with primary pane
          if (!isMobileView && chapterContentRef.current) {
            const primaryPane = chapterContentRef.current;

            // Calculate new scroll percentage of KJV after scrolling
            const newKjvScrollPercentage = kjvPane.scrollTop /
              (kjvPane.scrollHeight - kjvPane.clientHeight || 1);

            // Apply the same percentage to primary pane
            primaryPane.scrollTop = newKjvScrollPercentage *
              (primaryPane.scrollHeight - primaryPane.clientHeight || 1);

            // Update last scroll position for sync algorithm
            lastPrimaryScrollPos.current = primaryPane.scrollTop;
          }

          e.preventDefault();
        } catch (error) {
          console.error("Error during keyboard scroll:", error);
        } finally {
          // Reset the flag
          setTimeout(() => {
            isManuallyScrollingRef.current = false;
          }, 50);
        }
      }
      
      // 'o' key or PageUp key - page up (scrolls both sidebar and main content)
      else if ((e.key === 'o' || e.key === 'PageUp') && kjvContentRef.current) {
        // If sidebar is open, scroll the sidebar too
        if (showSidebar && sidebarScrollRef.current) {
          const sidebarPane = sidebarScrollRef.current;
          const sidebarPageHeight = sidebarPane.clientHeight * 0.9;
          const sidebarNewPosition = sidebarPane.scrollTop - sidebarPageHeight;
          sidebarPane.scrollTop = Math.max(0, sidebarNewPosition);
        }
        
        // Calculate page height (approx viewport height)
        const pageHeight = kjvContentRef.current.clientHeight * 0.9; // 90% of viewport

        // Set the flag to prevent feedback loops
        isManuallyScrollingRef.current = true;

        try {
          // Calculate relative scroll positions - KJV is now the reference pane
          const kjvPane = kjvContentRef.current;

          // Scroll KJV pane up
          const kjvNewPosition = kjvPane.scrollTop - pageHeight; // Subtract for up
          kjvPane.scrollTop = Math.max(0, kjvNewPosition); // Ensure we don't scroll past the top

          // Always synchronize with primary pane when using o/p keys
          if (chapterContentRef.current) {
            const primaryPane = chapterContentRef.current;

            // Calculate new scroll percentage of KJV after scrolling
            const newKjvScrollPercentage = kjvPane.scrollTop /
              (kjvPane.scrollHeight - kjvPane.clientHeight || 1);

            // Apply the same percentage to primary pane
            primaryPane.scrollTop = newKjvScrollPercentage *
              (primaryPane.scrollHeight - primaryPane.clientHeight || 1);

            // Update last scroll position for sync algorithm
            lastPrimaryScrollPos.current = primaryPane.scrollTop;
          }

          e.preventDefault();
        } catch (error) {
          console.error("Error during keyboard scroll:", error);
        } finally {
          // Reset the flag
          setTimeout(() => {
            isManuallyScrollingRef.current = false;
          }, 50);
        }
      }
      // 'p' key, PageDown key, ArrowDown key, or Spacebar - page down (matches pane 2 page-down button: scroll, or advance chapter at bottom)
      else if ((e.key === 'p' || e.key === ' ' || e.key === 'PageDown' || e.key === 'ArrowDown' || e.key === 's') && kjvContentRef.current && !showQuiz2Modal && !showWordsModal && !showYouTubeModal && !showOutlineModal && !showSearchModal && !verseModalData && !memorizeModalData && !chineseBreakdownData) {
        const kjvPane = kjvContentRef.current;
        const maxScroll = kjvPane.scrollHeight - kjvPane.clientHeight;
        const atBottom = maxScroll > 0 && kjvPane.scrollTop >= maxScroll - 5;
        const p2Book = pane2BookRef.current || selectedBookRef.current;
        const p2Chapter = pane2ChapterRef.current || selectedChapterRef.current;
        const hasNext = p2Book && p2Chapter < p2Book.chapters.length;

        if (atBottom && hasNext) {
          // At bottom with next chapter available — advance to next chapter (same as pane 2 page-down button)
          localStorage.removeItem('mobileScrollPosition');
          setMobileScrollPosition(0);
          setSelectedBook(p2Book);
          setSelectedChapter(p2Chapter + 1);
          setPane2Book(null);
          setPane2Chapter(null);
          setPrimaryReading({ book: p2Book, chapter: p2Chapter + 1 });
          setIsViewingCrossRef(false);
          setTimeout(() => { handleHomeReset(); }, 100);
        } else {
          // Not at bottom — page down with sync
          // If sidebar is open, scroll the sidebar too
          if (showSidebar && sidebarScrollRef.current) {
            const sidebarPane = sidebarScrollRef.current;
            const sidebarPageHeight = sidebarPane.clientHeight * 0.9;
            const sidebarNewPosition = sidebarPane.scrollTop + sidebarPageHeight;
            const sidebarMaxScroll = sidebarPane.scrollHeight - sidebarPane.clientHeight;
            sidebarPane.scrollTop = Math.min(sidebarMaxScroll, sidebarNewPosition);
          }

          const pageHeight = kjvPane.clientHeight * 0.9;
          isManuallyScrollingRef.current = true;

          try {
            kjvPane.scrollTop = Math.min(maxScroll, kjvPane.scrollTop + pageHeight);

            // Synchronize pane 1
            if (chapterContentRef.current) {
              const primaryPane = chapterContentRef.current;
              const newKjvScrollPercentage = kjvPane.scrollTop /
                (kjvPane.scrollHeight - kjvPane.clientHeight || 1);
              primaryPane.scrollTop = newKjvScrollPercentage *
                (primaryPane.scrollHeight - primaryPane.clientHeight || 1);
              lastPrimaryScrollPos.current = primaryPane.scrollTop;
            }

            if (isMobileView) {
              localStorage.setItem('mobileScrollPosition', chapterContentRef.current?.scrollTop.toString() || '0');
              setMobileScrollPosition(chapterContentRef.current?.scrollTop || 0);
            }
          } finally {
            setTimeout(() => {
              isManuallyScrollingRef.current = false;
            }, 50);
          }
        }

        e.preventDefault();
      }
      // 'z' key - go to previous chapter when available by simulating a click on the Previous Chapter button
      else if (e.key === 'z') {
        console.log("Z key pressed for Previous Chapter");

        // Find and click the Previous Chapter button
        const prevChapterButtons = Array.from(document.querySelectorAll('button'))
          .filter(button => button.textContent.includes('Previous Chapter'));

        if (prevChapterButtons.length > 0) {
          console.log("Found Previous Chapter button, clicking it");
          prevChapterButtons[0].click();
        } else if (bibleData && bibleData.length > 0 && selectedChapter > 1) {
          // Manual handling if button not found but chapter > 1
          handleChapterSelect(selectedChapter - 1);
        }

        e.preventDefault();
      }
      
      // 'q' key - directly click the left arrow button (previous book)
      else if (e.key === 'q' || e.key === 'Q' || e.keyCode === 81) {
        const leftArrowButton = document.querySelector('button[title="Previous book"]');
        if (leftArrowButton) {
          leftArrowButton.click();
        }
        e.preventDefault();
      }
      
      // 'w' key - directly click the right arrow button (next book)
      else if (e.key === 'w' || e.key === 'W' || e.keyCode === 87) {
        const rightArrowButton = document.querySelector('button[title="Next book"]');
        if (rightArrowButton) {
          rightArrowButton.click();
        }
        e.preventDefault();
      }
      
      // 'e' key - open Ref prompt modal
      else if (e.key === 'e' || e.key === 'E' || e.keyCode === 69) {
        if (!showWordsModal && !showQuiz2Modal && !showQuizModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showSearchModal && !showYouTubeModal && !showRefPrompt) {
          setTextPasteContent('');
          setTextParsedRefs([]);
          setShowRefPrompt(true);
        }
        e.preventDefault();
      }

      // 'd' key - toggle dark mode
      else if (e.key === 'd' || e.keyCode === 68) {
        // Find and click the dark mode toggle button
        const darkModeButton = Array.from(document.querySelectorAll('button'))
          .find(button => 
            (button.title && (button.title.includes('Switch to light mode') || button.title.includes('Switch to dark mode'))) && 
            (button.textContent.includes('Dark') || button.textContent.includes('Light'))
          );
        
        if (darkModeButton) {
          darkModeButton.click();
        } else {
          // If we can't find the button but toggleDarkMode is defined, call it directly
          toggleDarkMode();
        }
        
        e.preventDefault();
      }
      // ';' key - go to next chapter when available by simulating a click on the Next Chapter button
      else if (e.key === ';') {
        console.log("; key pressed for Next Chapter");
        console.log("Current state:", { 
          selectedBook: selectedBook?.abbrev, 
          selectedChapter, 
          totalChapters: selectedBook?.chapters.length 
        });

        // Simplified approach: directly find and click the Next Chapter button
        const nextChapterButtons = Array.from(document.querySelectorAll('button'))
          .filter(button => button.textContent.includes('Next Chapter'));

        console.log("Found Next Chapter buttons:", nextChapterButtons.length);

        if (nextChapterButtons.length > 0) {
          console.log("Found Next Chapter button, clicking it");
          console.log("Current React state before button click:", {
            selectedBook: selectedBook?.abbrev,
            selectedChapter: selectedChapter
          });
          nextChapterButtons[0].click();
          
          // Check state after a delay to see if it updated
          setTimeout(() => {
            console.log("React state 200ms after button click:", {
              selectedBook: selectedBook?.abbrev,
              selectedChapter: selectedChapter
            });
          }, 200);
        } else {
          console.log("No Next Chapter button found - this means we're at the last chapter");
          console.log("Doing nothing (not advancing to next book or Genesis)");
        }

        e.preventDefault();
      }
      // 'g' key - cycle through Firebase saved positions (visual only, no actions)
      else if (e.key === 'g' || e.key === 'G') {
        // First, enable Firebase if it's not already enabled
        const firebaseToggleButton = document.querySelector('button[title*="Firebase loading is"]');
        if (firebaseToggleButton && firebaseToggleButton.textContent.includes('OFF')) {
          firebaseToggleButton.click();
          console.log("g key pressed - auto-enabled Firebase");
        }
        
        // Find the Firebase position select element by its unique class
        const firebaseSelect = document.querySelector('select.firebase-position-select');
        if (firebaseSelect && firebaseSelect.options.length > 1) {
          // Get current selected index
          let currentIndex = firebaseSelect.selectedIndex;
          
          // Skip the first option ("Select position...") and cycle through actual positions
          if (currentIndex === 0 || currentIndex === firebaseSelect.options.length - 1) {
            currentIndex = 1; // Start from first real position
          } else {
            currentIndex += 1; // Move to next position
          }
          
          // Update the select value AND trigger change event to update selectedKey state
          firebaseSelect.selectedIndex = currentIndex;
          firebaseSelect.dispatchEvent(new Event('change', { bubbles: true }));
          
          console.log(`g key pressed - cycled Firebase position to ${firebaseSelect.options[currentIndex].text}`);
        }
        e.preventDefault();
      }
      // 'y' key - go to previous chapter (-1) (y/t for modal handled above)
      else if (e.key === 'y' || e.key === 'Y') {
        console.log("Y key pressed for Previous Chapter");
        // Find and click the Previous Chapter button
        const prevChapterButtons = document.querySelectorAll('button');
        let prevButton = null;
        
        for (let i = 0; i < prevChapterButtons.length; i++) {
          const buttonText = prevChapterButtons[i].textContent || prevChapterButtons[i].innerText;
          if (buttonText.includes('Previous Chapter') || buttonText.includes('Prev Chapter')) {
            prevButton = prevChapterButtons[i];
            break;
          }
        }
        
        if (prevButton && !prevButton.disabled) {
          prevButton.click();
          console.log("Previous Chapter button clicked");
        } else {
          console.log("Previous Chapter button not found or disabled");
        }
        e.preventDefault();
      }
      // 'v' key - trigger ch:v clipboard navigation
      else if (e.key === 'v' || e.key === 'V') {
        const chvButton = document.querySelector('button[title="Read clipboard for chapter:verse and go to that verse"]');
        if (chvButton) chvButton.click();
        e.preventDefault();
      }

      // '/' key - toggle Read to End button (disabled while the Memorize or Chinese
      // breakdown modal is open, so their own reading keys aren't interrupted by the
      // chapter-wide TTS toggle)
      else if ((e.key === '/' || e.keyCode === 191) && !memorizeModalData && !chineseBreakdownData) {
        // Find and click the Read to End toggle button
        const readToEndButton = Array.from(document.querySelectorAll('button'))
          .find(btn => btn.textContent.includes('Read2End'));
        
        if (readToEndButton) {
          readToEndButton.click();
          console.log("/ key pressed - toggled Read to End");
        }
        e.preventDefault();
      }
      // 'j' key - read highlighted text in first visible TTS tooltip language
      else if (e.key === 'j' || e.key === 'J') {
        const sel = window.getSelection();
        const text = sel ? sel.toString().trim() : '';
        if (text) {
          let visMap = {};
          try { visMap = JSON.parse(localStorage.getItem('bible-tts-tooltip-visible')) || {}; } catch {}
          const firstVisible = TTS_TOOLTIP_LANGS.find(l => !(l.key in visMap) || visMap[l.key]);
          if (firstVisible) speakSelectedText(text, firstVisible.lang);
        }
        e.preventDefault();
      }
      // Left Arrow - go to previous chapter (skip when Recite, Outline, Verse Commentary, or Memorize modal is open)
      else if (e.key === 'ArrowLeft') {
        if (showQuiz2Modal || showOutlineModal || verseModalData || memorizeModalData) return;
        const prevBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Previous Chapter'));
        if (prevBtn) prevBtn.click();
        e.preventDefault();
      }
      // Right Arrow - go to next chapter (skip when Recite, Outline, Verse Commentary, or Memorize modal is open)
      else if (e.key === 'ArrowRight') {
        if (showQuiz2Modal || showOutlineModal || verseModalData || memorizeModalData) return;
        const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next Chapter'));
        if (nextBtn) nextBtn.click();
        e.preventDefault();
      }
      // '[' key - go to previous verse (copy of ArrowLeft functionality)
      else if (e.key === '[') {
        // Dispatch custom event to navigate to previous verse
        const event = new CustomEvent('navigateVerse', {
          detail: { direction: 'previous' }
        });
        window.dispatchEvent(event);
        e.preventDefault();
      }
      // ']' key - go to next verse (copy of ArrowRight functionality)
      else if (e.key === ']') {
        // Dispatch custom event to navigate to next verse
        const event = new CustomEvent('navigateVerse', {
          detail: { direction: 'next' }
        });
        window.dispatchEvent(event);
        e.preventDefault();
      }
      // Apostrophe (') key - speak the current book and chapter (moved from Shift+5)
      else if (e.key === "'" || e.key === "'") {
        console.log('i key pressed - speaking book and chapter');
        console.log('selectedBook:', selectedBook);
        console.log('selectedChapter:', selectedChapter);
        console.log('pendingBookSelection:', pendingBookSelection);
        
        // Use the most current book information available
        // Priority: pendingBookSelection -> selectedBook -> fallback to page title detection
        let currentBook = null;
        let currentChapter = selectedChapter;
        
        // Always try to get the current chapter from DOM first since state might be stale
        const chapterSelect = document.querySelector('select.border.border-gray-300, select.border.border-gray-600');
        if (chapterSelect) {
          const selectedChapterFromDOM = parseInt(chapterSelect.value);
          if (selectedChapterFromDOM) {
            currentChapter = selectedChapterFromDOM;
            console.log('Found chapter from DOM:', currentChapter);
          }
        }
        
        if (pendingBookSelection) {
          currentBook = pendingBookSelection;
          console.log('Using pendingBookSelection:', currentBook.abbrev);
        } else if (selectedBook) {
          currentBook = selectedBook;
          console.log('Using selectedBook:', currentBook.abbrev);
        } else {
          // Try to detect from page title and DOM elements as fallback
          const pageTitle = document.querySelector('h1')?.textContent || 'Unknown';
          console.log('Visual page title:', pageTitle);
          
          // Create a simple book detection without relying on bibleData
          const bookNameToAbbrev = {
            'Genesis': 'gn', 'Exodus': 'ex', 'Leviticus': 'lv', 'Numbers': 'nm', 'Deuteronomy': 'dt',
            'Joshua': 'js', 'Judges': 'jud', 'Ruth': 'rt', '1 Samuel': '1sm', '2 Samuel': '2sm',
            '1 Kings': '1kgs', '2 Kings': '2kgs', '1 Chronicles': '1ch', '2 Chronicles': '2ch',
            'Ezra': 'ezr', 'Nehemiah': 'ne', 'Esther': 'et', 'Job': 'job', 'Psalms': 'ps',
            'Proverbs': 'prv', 'Ecclesiastes': 'ec', 'Song of Solomon': 'so', 'Isaiah': 'is',
            'Jeremiah': 'jr', 'Lamentations': 'lm', 'Ezekiel': 'ez', 'Daniel': 'dn',
            'Hosea': 'ho', 'Joel': 'jl', 'Amos': 'am', 'Obadiah': 'ob', 'Jonah': 'jn',
            'Micah': 'mi', 'Nahum': 'na', 'Habakkuk': 'hk', 'Zephaniah': 'zp', 'Haggai': 'hg',
            'Zechariah': 'zc', 'Malachi': 'ml', 'Matthew': 'mt', 'Mark': 'mk', 'Luke': 'lk',
            'John': 'jo', 'Acts': 'act', 'Romans': 'rm', '1 Corinthians': '1co', '2 Corinthians': '2co',
            'Galatians': 'gl', 'Ephesians': 'eph', 'Philippians': 'ph', 'Colossians': 'cl',
            '1 Thessalonians': '1ts', '2 Thessalonians': '2ts', '1 Timothy': '1tm', '2 Timothy': '2tm',
            'Titus': 'tt', 'Philemon': 'phm', 'Hebrews': 'hb', 'James': 'jm', '1 Peter': '1pe',
            '2 Peter': '2pe', '1 John': '1jo', '2 John': '2jo', '3 John': '3jo', 'Jude': 'jd',
            'Revelation': 're'
          };
          
          console.log('Searching for book name in title...');
          for (const [bookName, abbrev] of Object.entries(bookNameToAbbrev)) {
            console.log(`Checking "${bookName}" against title "${pageTitle}"`);
            if (pageTitle.includes(bookName)) {
              // Create a simple book object
              currentBook = { abbrev: abbrev, book: bookName };
              console.log('Detected book from page title:', abbrev, '->', bookName);
              break;
            }
          }
          
          if (!currentBook) {
            console.log('No book matched the page title');
          }
        }
        
        if (currentBook) {
          // Dispatch custom event to speak current book and chapter
          const event = new CustomEvent('speakBookChapter', {
            detail: {
              book: currentBook,
              chapter: currentChapter
            }
          });
          console.log('Dispatching speakBookChapter event:', event.detail);
          window.dispatchEvent(event);
        } else {
          console.log('No book found to speak');
        }
        
        e.preventDefault();
      }
      // '\' key - speak the currently selected verse number (duplicate of ']' key)
      else if (e.key === '\\') {
        console.log('\\ key pressed - speaking selected verse');
        
        // Find the verse selector button
        const verseButton = document.querySelector('button.bg-purple-100.text-purple-700');
        if (verseButton) {
          const buttonText = verseButton.textContent || '';
          console.log('Found verse button text:', buttonText);
          
          // Extract verse number from text like "Verse 1"
          const verseMatch = buttonText.match(/Verse (\d+)/);
          if (verseMatch) {
            const verseNumber = verseMatch[1];
            console.log('Extracted verse number:', verseNumber);
            
            // Dispatch custom event to speak the verse number
            const event = new CustomEvent('speakVerseNumber', {
              detail: {
                verseNumber: verseNumber
              }
            });
            console.log('Dispatching speakVerseNumber event:', event.detail);
            window.dispatchEvent(event);
          } else {
            console.log('Could not extract verse number from button text');
          }
        } else {
          console.log('Verse button not found');
        }
        
        e.preventDefault();
      }
      // Escape key - close modals first, then toggle sidebar
      else if (e.key === 'Escape') {
        if (showStudyQModal) {
          setShowStudyQModal(false);
        } else if (showQuizModal) {
          setShowQuizModal(false);
        } else if (showBucketsModal) {
          setShowBucketsModal(false);
        } else if (showSearchModal) {
          setShowSearchModal(false);
        } else if (showCollectionModal) {
          if (collectionVersePreview) setCollectionVersePreview(null);
          else setShowCollectionModal(false);
        } else if (showDropboxModal) {
          setShowDropboxModal(false);
        } else if (showNotesModal) {
          setShowNotesModal(false);
        } else if (showYouTubeModal) {
          setShowYouTubeModal(false);
        } else if (showDramatizedModal) {
          setShowDramatizedModal(false);
        } else if (showWordsModal) {
          setShowWordsModal(false);
        } else if (showQuiz2Modal) {
          setShowQuiz2Modal(false);
        } else if (showRefPrompt) {
          setShowRefPrompt(false);
        } else if (showBookNavModal) {
          setShowBookNavModal(false);
          setBookNavInput('');
        }
        e.preventDefault();
      }
      
      
      // 'b' key - go to previous chapter (only when no modal is open)
      else if ((e.key === 'b' || e.key === 'B') && !showSearchModal && !showQuizModal && !showQuiz2Modal && !showCollectionModal && !showDropboxModal && !showBucketsModal && !showCursiveModal && !showBreatheModal && !showWordsModal && !showYouTubeModal) {
        if (selectedBook && selectedChapter > 1) {
          setSelectedChapter(selectedChapter - 1);
          setPrimaryReading({ book: selectedBook, chapter: selectedChapter - 1 });
          setIsViewingCrossRef(false);
          setPane2Book(null);
          setPane2Chapter(null);
          localStorage.removeItem('mobileScrollPosition');
          setMobileScrollPosition(0);
          setTimeout(() => { handleHomeReset(); }, 100);
        }
        e.preventDefault();
      }
      // Cmd+C (or Ctrl+C) - trigger TTS for top visible verse in pane 2, only when no text is selected
      else if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
        const selection = window.getSelection();
        if (selection && selection.toString().length > 0) return; // let native copy work
        const pane = kjvContentRef.current;
        if (!pane) return;
        const paneRect = pane.getBoundingClientRect();
        let topVerse = 1;
        for (let i = 1; i <= 200; i++) {
          const el = document.getElementById(`right-pane-verse-${i}`);
          if (!el) break;
          const elRect = el.getBoundingClientRect();
          if (elRect.bottom > paneRect.top + 40) { topVerse = i; break; }
        }
        const bottomBtns = document.getElementById('pane2-bottom-buttons');
        const atBottom = bottomBtns && bottomBtns.getBoundingClientRect().top < paneRect.bottom;
        let lastVerse = topVerse;
        if (atBottom) {
          for (let i = topVerse + 1; i <= 200; i++) {
            if (!document.getElementById(`right-pane-verse-${i}`)) break;
            lastVerse = i;
          }
        }
        window.dispatchEvent(new CustomEvent('speakVerseContent', {
          detail: { verseNumber: topVerse, lastVerse: lastVerse, lang: sidebarLang || 'en' }
        }));
        e.preventDefault();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTranslation, showSidebar, showQuizModal, showSearchModal, storyIntroTab, showCollectionModal, collectionVersePreview, showDropboxModal, showBucketsModal, showCursiveModal, showBreatheModal, showWordsModal, showQuiz2Modal, showYouTubeModal, showDramatizedModal, showRefPrompt, showBookNavModal, loadStorytimeForCurrent, showOutlineModal, verseModalData, memorizeModalData, chineseBreakdownData, dropboxAccessToken, showCopyChaptersModal]);
  
  // Save reading position to localStorage when it changes
  useEffect(() => {
    if (selectedBook) {
      try {
        const stateToSave = {
          bookAbbrev: selectedBook.abbrev,
          chapter: selectedChapter,
          translation: selectedTranslation,
          rightPaneTranslation,
          primaryReading: {
            bookAbbrev: primaryReading.book?.abbrev,
            chapter: primaryReading.chapter
          },
          isViewingCrossRef,
          stickyPane,
          isDarkMode,
          themeMode,
          mobileScrollPosition: isMobileView ? chapterContentRef.current?.scrollTop || 0 : 0
        };
        localStorage.setItem('bibleReaderState', JSON.stringify(stateToSave));
      } catch (e) {
        console.warn("Error saving state to localStorage:", e);
      }
    }
  }, [selectedBook, selectedChapter, selectedTranslation, rightPaneTranslation, primaryReading, isViewingCrossRef, stickyPane, isDarkMode, themeMode, isMobileView]);

  // Initialize Firebase database keys if they don't exist
  useEffect(() => {
    const initializeFirebaseKeys = async () => {
      try {
        // Define the keys we want to ensure exist
        const keyNames = ['1', '2', '3'];
        
        // Check and create keys if they don't exist
        for (const key of keyNames) {
          const keyRef = ref(database, `${theVocabDatabaseName}/${key}-position`);
          const snapshot = await get(keyRef);
          
          if (!snapshot.exists()) {
            // If key doesn't exist, initialize with empty object
            const initialData = JSON.stringify({
              bookAbbrev: 'gn',
              chapter: 1,
              translation: 'en_kjv.json',
              timestamp: Date.now(),
              stickyPane: 'kjv'
            });
            
            await set(keyRef, initialData);
            console.log(`Initialized Firebase key: ${key}-position`);
          }
        }
      } catch (error) {
        console.error('Error initializing Firebase keys:', error);
      }
    };

    initializeFirebaseKeys();
  }, []);


  // Touch scroll functions
  const handleTouchPageDown = useCallback((scrollAmount = 0.9) => {
    if (!kjvContentRef.current) return;
    
    const pageHeight = kjvContentRef.current.clientHeight * scrollAmount;
    isManuallyScrolling.current = true;

    try {
      const kjvPane = kjvContentRef.current;
      const kjvNewPosition = kjvPane.scrollTop + pageHeight;
      const kjvMaxScroll = kjvPane.scrollHeight - kjvPane.clientHeight;
      kjvPane.scrollTop = Math.min(kjvMaxScroll, kjvNewPosition);

      if (!isMobileView && chapterContentRef.current) {
        const primaryPane = chapterContentRef.current;
        const newKjvScrollPercentage = kjvPane.scrollTop / (kjvPane.scrollHeight - kjvPane.clientHeight || 1);
        primaryPane.scrollTop = newKjvScrollPercentage * (primaryPane.scrollHeight - primaryPane.clientHeight || 1);
        lastPrimaryScrollPos.current = primaryPane.scrollTop;
      }

      if (isMobileView) {
        localStorage.setItem('mobileScrollPosition', chapterContentRef.current?.scrollTop.toString() || '0');
        setMobileScrollPosition(chapterContentRef.current?.scrollTop || 0);
      }
    } finally {
      setTimeout(() => {
        isManuallyScrolling.current = false;
      }, 50);
    }
  }, [isMobileView, setMobileScrollPosition]);

  const handleIndependentRightScroll = useCallback((scrollAmount = 0.9) => {
    if (!kjvContentRef.current) return;
    
    const pageHeight = kjvContentRef.current.clientHeight * scrollAmount;
    isManuallyScrolling.current = true;

    try {
      const kjvPane = kjvContentRef.current;
      const kjvNewPosition = kjvPane.scrollTop + pageHeight;
      const kjvMaxScroll = kjvPane.scrollHeight - kjvPane.clientHeight;
      kjvPane.scrollTop = Math.min(kjvMaxScroll, kjvNewPosition);
    } finally {
      setTimeout(() => {
        isManuallyScrolling.current = false;
      }, 50);
    }
  }, []);

  // Centralized Home function to reset all scroll positions and state
  const handleHomeReset = useCallback(() => {
    // Reset scroll positions for both panes
    if (chapterContentRef.current) {
      chapterContentRef.current.scrollTop = 0;
    }
    if (kjvContentRef.current) {
      kjvContentRef.current.scrollTop = 0;
    }

    // Reset mobile scroll position state and localStorage
    if (isMobileView) {
      localStorage.setItem('mobileScrollPosition', '0');
      setMobileScrollPosition(0);
    }

    // Reset manual scrolling flag
    isManuallyScrolling.current = false;
  }, [isMobileView, setMobileScrollPosition]);

  // Page-down button handler: scrolls pane 2 one page and syncs pane 1 to the same scroll percentage (same as keyboard page-down)
  const pageDownBothPanes = useCallback(() => {
    const kjvPane = kjvContentRef.current;
    const primaryPane = chapterContentRef.current;
    // When the Outline modal covers pane 2, its tree is what the reader sees, so it drives the scroll
    const outlineTree = showOutlineModal ? document.getElementById('outline-tree-scroll') : null;
    const driver = outlineTree || (kjvPane && kjvPane.offsetParent !== null ? kjvPane : primaryPane);
    if (!driver) return;
    const maxScroll = driver.scrollHeight - driver.clientHeight;
    isManuallyScrolling.current = true;
    try {
      driver.scrollTop = Math.min(maxScroll, driver.scrollTop + driver.clientHeight * 0.9);
      const pct = driver.scrollTop / (maxScroll || 1);
      [primaryPane, kjvPane].forEach(other => {
        if (other && other !== driver && other.offsetParent !== null) {
          other.scrollTop = pct * (other.scrollHeight - other.clientHeight || 1);
        }
      });
      if (primaryPane) lastPrimaryScrollPos.current = primaryPane.scrollTop;
    } finally {
      setTimeout(() => { isManuallyScrolling.current = false; }, 50);
    }
  }, [showOutlineModal]);

  // Keep pane 1, pane 2 and the Outline tree scrolled to the same percentage when the user scrolls any of them
  // (wheel, touch, keyboard, scrollbar drag). Programmatic scrolls (verse jumps etc.) are not mirrored.
  useEffect(() => {
    let lastInput = 0;
    let pointerDown = false;
    const expected = new Map(); // pane -> scrollTop we set programmatically, so its echo scroll event is ignored
    const markInput = () => { lastInput = Date.now(); };
    const onPointerDown = () => { pointerDown = true; markInput(); };
    const onPointerUp = () => { pointerDown = false; markInput(); };
    const onScroll = (e) => {
      const src = e.target;
      if (!src || src.nodeType !== 1) return;
      if (expected.has(src)) {
        const exp = expected.get(src);
        expected.delete(src);
        if (Math.abs(src.scrollTop - exp) < 2) return;
      }
      if (isManuallyScrolling.current) return;
      const tree = document.getElementById('outline-tree-scroll');
      const panes = [chapterContentRef.current, kjvContentRef.current, tree];
      if (!panes.includes(src)) return;
      if (!pointerDown && Date.now() - lastInput > 400) return;
      markInput(); // keep a smooth/momentum scroll gesture (e.g. extension page-down) alive while it continues
      const srcMax = src.scrollHeight - src.clientHeight;
      if (srcMax <= 0) return;
      const pct = src.scrollTop / srcMax;
      panes.forEach(other => {
        if (!other || other === src || other.offsetParent === null) return;
        const target = pct * (other.scrollHeight - other.clientHeight);
        if (Math.abs(other.scrollTop - target) < 1) return;
        other.scrollTop = target;
        expected.set(other, other.scrollTop);
        setTimeout(() => { if (expected.get(other) === other.scrollTop) expected.delete(other); }, 150);
      });
      if (chapterContentRef.current) lastPrimaryScrollPos.current = chapterContentRef.current.scrollTop;
    };
    document.addEventListener('wheel', markInput, true);
    document.addEventListener('touchmove', markInput, true);
    document.addEventListener('keydown', markInput, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('wheel', markInput, true);
      document.removeEventListener('touchmove', markInput, true);
      document.removeEventListener('keydown', markInput, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  const handlePaneClick = useCallback((event, pane) => {
    if (!dualPanePD) return;
    // Block page-down for 500ms after a chapter advance
    if (Date.now() - pane2ChapterChangedAt.current < 2000) return;
    if (event.target.tagName === 'A' || event.target.tagName === 'BUTTON' || event.target.closest('button') || event.target.closest('a') || event.target.closest('select')) return;
    const container = pane === 'left' ? chapterContentRef.current : kjvContentRef.current;
    if (!container) return;
    const pageHeight = container.clientHeight * 0.9;
    const maxScroll = container.scrollHeight - container.clientHeight;
    const atBottom = container.scrollTop >= maxScroll - 5;

    if (pane === 'right' && atBottom) {
      pane2BottomClickCount.current += 1;
      if (pane2BottomClickCount.current >= 3) {
        pane2BottomClickCount.current = 0;
        // Advance both panes to pane 2's next chapter
        const p2Book = pane2Book || selectedBook;
        const p2Chapter = pane2Chapter || selectedChapter;
        if (p2Book && p2Chapter < p2Book.chapters.length) {
          const nextChapter = p2Chapter + 1;
          pane2ChapterChangedAt.current = Date.now();
          setSelectedBook(p2Book);
          setSelectedChapter(nextChapter);
          setPane2Book(null);
          setPane2Chapter(null);
          setPrimaryReading({ book: p2Book, chapter: nextChapter });
          setIsViewingCrossRef(false);
          setTimeout(() => { handleHomeReset(); }, 100);
        }
      }
      return;
    }

    // Not at bottom (or left pane) — reset counter and page down
    if (pane === 'right') pane2BottomClickCount.current = 0;
    container.scrollTop = Math.min(maxScroll, container.scrollTop + pageHeight);
  }, [dualPanePD, pane2Book, pane2Chapter, selectedBook, selectedChapter, handleHomeReset]);

  // Load Bible data and cross-references on component mount
  useEffect(() => {
    
    const loadData = async () => {
      try {
        setLoading(true);

        // Landing from a shared verse link (e.g. the right-click "Open in Vercel-Bible" menu, or
        // any external ?bookname&chapter:verse deep link) should always show the public-domain
        // KJV / WEB translations — matching the linked BibleGateway passage — regardless of
        // whatever translations were last used in this browser.
        let isDeepLinkLanding = false;
        try {
          const deepLinkParams = new URLSearchParams(window.location.search);
          isDeepLinkLanding = Array.from(deepLinkParams.keys()).length > 0 && !deepLinkParams.get('code');
        } catch {
          isDeepLinkLanding = false;
        }
        if (isDeepLinkLanding) {
          if (selectedTranslation !== 'en_kjv.json') {
            setSelectedTranslation('en_kjv.json');
            return;
          }
          if (rightPaneTranslation !== 'en_web.json') {
            setRightPaneTranslation('en_web.json');
            return;
          }
        }

        const baseUrl = getBaseUrl();
        console.log("Using base URL:", baseUrl);
        console.log("Current hostname:", window.location.hostname);
        console.log("Current pathname:", window.location.pathname);
        console.log("Loading translation:", selectedTranslation);
        
        // First try loading Bible data from static file with the selected translation
        console.log("Attempting to load Bible data from", `${baseUrl}/${selectedTranslation}`);
        let bibleData;
        let bibleResponse;
        let usingApiEndpoint = false;
        
        try {
          bibleResponse = await fetch(`${baseUrl}/${selectedTranslation}`);
          console.log("Bible data response status:", bibleResponse.status);
          
          // Check if we got HTML instead of JSON (common error with Vercel)
          const contentType = bibleResponse.headers.get('content-type');
          if (contentType && contentType.includes('text/html')) {
            console.warn("Received HTML instead of JSON, will try API endpoint");
            throw new Error("Received HTML instead of JSON");
          }
          
          if (!bibleResponse.ok) {
            throw new Error(`HTTP error! Status: ${bibleResponse.status}`);
          }
          
          // Try to parse the JSON
          bibleData = await bibleResponse.json();
        } catch (directError) {
          console.warn("Error loading from direct file:", directError.message);
          
          // Try the API endpoint instead
          console.log("Trying API endpoint as fallback...");
          try {
            usingApiEndpoint = true;
            // For local development, we need to use a different port for the API server
            const apiBaseUrl = window.location.hostname === 'localhost' ? 'http://localhost:3001' : baseUrl;
            const apiUrl = `${apiBaseUrl}/api/json/${selectedTranslation}`;
            console.log("Attempting to fetch from API:", apiUrl);
            
            const apiResponse = await fetch(apiUrl);
            console.log("API response status:", apiResponse.status);
            
            if (!apiResponse.ok) {
              throw new Error(`API HTTP error! Status: ${apiResponse.status}`);
            }
            
            bibleData = await apiResponse.json();
          } catch (apiError) {
            console.error("API endpoint also failed:", apiError);
            throw new Error(`Failed to load Bible data: ${directError.message}. API fallback also failed: ${apiError.message}`);
          }
        }
        
        console.log("Bible data loaded successfully, first book:", bibleData[0]?.abbrev);
        console.log("Data loaded using", usingApiEndpoint ? "API endpoint" : "direct file access");
        setBibleData(bibleData);
        
        // Load right pane Bible data (either KJV or BBE based on rightPaneTranslation)
        try {
          console.log(`Loading right pane Bible data (${rightPaneTranslation}) for the second panel`);
          const rightPaneResponse = await fetch(`${baseUrl}/${rightPaneTranslation}`);
          
          if (!rightPaneResponse.ok) {
            // Try API endpoint as fallback
            const apiBaseUrl = window.location.hostname === 'localhost' ? 'http://localhost:3001' : baseUrl;
            const rightPaneApiResponse = await fetch(`${apiBaseUrl}/api/json/${rightPaneTranslation}`);
            
            if (!rightPaneApiResponse.ok) {
              throw new Error(`Failed to load right pane Bible data (${rightPaneTranslation})`);
            }
            
            const rightPaneData = await rightPaneApiResponse.json();
            setRightPaneBibleData(rightPaneData);
          } else {
            const rightPaneData = await rightPaneResponse.json();
            setRightPaneBibleData(rightPaneData);
          }
        } catch (rightPaneError) {
          console.error(`Failed to load right pane Bible data (${rightPaneTranslation}):`, rightPaneError);
          // Use the current Bible data as fallback if the translations match
          if (selectedTranslation === rightPaneTranslation) {
            setRightPaneBibleData(bibleData);
          } else {
            // Try to use KJV as a fallback
            try {
              const fallbackResponse = await fetch(`${baseUrl}/en_kjv.json`);
              if (fallbackResponse.ok) {
                const fallbackData = await fallbackResponse.json();
                setRightPaneBibleData(fallbackData);
              }
            } catch (fallbackError) {
              console.error("Failed to load fallback right pane data:", fallbackError);
            }
          }
        }
        
        // Load saved reading position from localStorage or default to Genesis
        let savedBook = null;
        let savedChapter = 1;
        let savedTranslation = selectedTranslation;
        // Try to load saved state from localStorage
        try {
          const savedState = localStorage.getItem('bibleReaderState');
          if (savedState) {
            const parsedState = JSON.parse(savedState);
            savedTranslation = parsedState.translation || selectedTranslation;

            // Always use KJV as the sticky pane
            setStickyPane('kjv');

            // Restore theme mode setting if available
            if (parsedState.themeMode) {
              setThemeMode(parsedState.themeMode);
            } else if (parsedState.isDarkMode !== undefined) {
              setThemeMode(parsedState.isDarkMode ? 'dark' : 'light');
            }

            // Restore right pane translation if available (skip on a deep-link landing — see above)
            if (!isDeepLinkLanding && parsedState.rightPaneTranslation) {
              const isRightTranslationAvailable = translations.some(t => t.id === parsedState.rightPaneTranslation);
              if (isRightTranslationAvailable) {
                setRightPaneTranslation(parsedState.rightPaneTranslation);
              }
            }

            // Check if the saved translation is still available
            const isTranslationAvailable = translations.some(t => t.id === savedTranslation);

            // If the saved translation is available and different from the current one, load it
            // (skip on a deep-link landing — see above)
            if (!isDeepLinkLanding && isTranslationAvailable && savedTranslation !== selectedTranslation) {
              setSelectedTranslation(savedTranslation);
              // Return early as changing the translation will trigger a reload
              return;
            }

            // If the saved translation is no longer available (e.g., he_heb.json was replaced),
            // we'll continue with the default translation

            // Always try to restore saved position regardless of translation (skipped on a deep-link
            // landing since the deep-link effect sets the book/chapter directly from the URL)
            if (!isDeepLinkLanding && bibleData) {
              const bookAbbrev = parsedState.bookAbbrev;
              savedBook = bibleData.find(b => b.abbrev === bookAbbrev);
              savedChapter = parsedState.chapter || 1;
              
              // Also restore primary reading state
              if (parsedState.primaryReading) {
                const primaryBookAbbrev = parsedState.primaryReading.bookAbbrev;
                const primaryBook = bibleData.find(b => b.abbrev === primaryBookAbbrev);
                if (primaryBook) {
                  setPrimaryReading({
                    book: primaryBook,
                    chapter: parsedState.primaryReading.chapter || 1
                  });
                }
                
                // Restore cross-reference viewing state
                setIsViewingCrossRef(parsedState.isViewingCrossRef || false);
              }
            }
          }
        } catch (e) {
          console.warn("Error loading saved state:", e);
          // Continue with defaults if localStorage fails
        }
        
        // Set selected book (from saved state or default to first book)
        console.log("=== INITIALIZING BOOK/CHAPTER STATE ===");
        console.log("savedBook:", savedBook?.abbrev);
        console.log("savedChapter:", savedChapter);
        console.log("bibleData length:", bibleData?.length);
        
        if (savedBook) {
          console.log("✓ Using saved state - setting book:", savedBook.abbrev, "chapter:", savedChapter);
          setSelectedBook(savedBook);
          setSelectedChapter(savedChapter);
          // Seed ref history with the restored book/chapter
          const label = `${getBookName(savedBook.abbrev)} ${savedChapter}`;
          setRefHistory([{ raw: label, parsed: { abbrev: savedBook.abbrev, chapter: savedChapter } }]);
        } else if (bibleData && bibleData.length > 0) {
          console.log("✓ Using default state - setting book:", bibleData[0].abbrev, "chapter: 1");
          setSelectedBook(bibleData[0]);
          setPrimaryReading({
            book: bibleData[0],
            chapter: 1
          });
          // Seed ref history with default book
          const label = `${getBookName(bibleData[0].abbrev)} 1`;
          setRefHistory([{ raw: label, parsed: { abbrev: bibleData[0].abbrev, chapter: 1 } }]);
        } else {
          console.log("❌ No state to set - no savedBook and no bibleData");
        }
        
        setLoading(false);
        
        // Reset the scroll sync initialized flag
          
        // In mobile view, restore the scroll position from our dedicated localStorage item
        // But only restore scroll if we're not just changing chapters with Next Chapter button
        if (isMobileView && chapterContentRef?.current) {
          try {
            // Explicitly get the stored scroll position from localStorage
            const storedScrollPosition = localStorage.getItem('mobileScrollPosition');
            
            // Next Chapter button navigation will have already cleared this,
            // so it will only restore position when toggling translations or coming back to the app
            if (storedScrollPosition && parseInt(storedScrollPosition) > 0) {
              const scrollPosition = parseInt(storedScrollPosition);
              console.log("Found stored mobile scroll position:", scrollPosition);
              
              // Use a series of attempts to restore the scroll position
              // This improves reliability across different devices
              const restoreScroll = (attempts = 0) => {
                if (attempts >= 10) return; // Stop after 10 attempts
                
                setTimeout(() => {
                  // Additional safety check to ensure ref is still valid
                  if (chapterContentRef?.current) {
                    console.log(`Attempt ${attempts+1} to restore scroll to ${scrollPosition}`);
                    chapterContentRef.current.scrollTop = scrollPosition;
                    
                    // If we're not at the right position yet, try again
                    if (Math.abs(chapterContentRef.current.scrollTop - scrollPosition) > 10) {
                      restoreScroll(attempts + 1);
                    } else {
                      console.log("Successfully restored scroll position");
                      // Update ref for scroll sync if it exists
                      if (lastPrimaryScrollPos) {
                        lastPrimaryScrollPos.current = scrollPosition;
                      }
                    }
                  }
                }, 100 * (attempts + 1)); // Increasing delays: 100ms, 200ms, 300ms, etc.
              };
              
              // Start the restoration attempts
              restoreScroll();
            }
          } catch (e) {
            console.warn("Error restoring mobile scroll position:", e);
          }
        }
      } catch (err) {
        console.error("Failed to load data:", err);
        // Fix error message if it's referring to the old Hebrew Bible file
        let errorMessage = err.message;
        if (errorMessage.includes('he_heb.json')) {
          errorMessage = errorMessage.replace('he_heb.json', 'Hebrew Bible files (he_heb_no_strong.json or he_heb_strong.json)');
        }
        
        setError(`Failed to load Bible data: ${errorMessage}. Make sure the ${selectedTranslation} file exists in the public folder.`);
        setLoading(false);
      }
    };
    
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTranslation, rightPaneTranslation]);
  

  // Handle sticky pane change
  const handleStickyPaneChange = (paneType) => {
    setStickyPane(paneType);
  };
  
  // Handle MP3 audio button click
  const handleAudioButtonClick = () => {
    if (!selectedBook) return;
    
    // Get the audio URL for the current book and chapter
    const audioUrl = getAudioUrl(selectedBook.abbrev, selectedChapter);
    
    // Open the audio in a new window
    window.open(audioUrl, '_blank');
  };
  
  // Handle clipboard button click to copy VLC command
  const handleClipboardButtonClick = () => {
    if (!selectedBook) return;
    
    // Get the VLC command text for the current book and chapter
    const clipText = getClipUrl(selectedBook.abbrev, selectedChapter);
    
    // Copy to clipboard using the Clipboard API
    navigator.clipboard.writeText(clipText)
      .then(() => {
        // Show a temporary tooltip or notification
        alert(`Copied to clipboard: ${clipText}`);
      })
      .catch(err => {
        console.error('Failed to copy text: ', err);
        alert('Failed to copy to clipboard. ' + err);
      });
  };
  
  // Cycle through theme modes: light → dark → sepia → light
  const toggleDarkMode = () => {
    setThemeMode(prev => prev === 'light' ? 'dark' : prev === 'dark' ? 'sepia' : 'light');
  };


  // Handle book selection
  const handleBookSelect = (abbrev) => {
    console.log("=== handleBookSelect called ===", {
      abbrev,
      currentSelectedBook: selectedBook?.abbrev,
      currentSelectedChapter: selectedChapter
    });
    if (bibleData) {
      const book = bibleData.find(b => b.abbrev === abbrev);
      console.log("✓ setSelectedBook called with:", book?.abbrev);
      setSelectedBook(book);
      console.log("✓ setSelectedChapter called with: 1");
      setSelectedChapter(1); // Reset to first chapter when book changes
      setShowCrossRef(null); // Hide any cross-reference popup
      
      // Update primary reading
      setPrimaryReading({
        book: book,
        chapter: 1
      });
      setIsViewingCrossRef(false);

      // Auto-add to ref history
      setRefHistory(prev => {
        if (prev.length > 0 && prev[prev.length - 1].parsed.abbrev === abbrev) return prev;
        const label = `${getBookName(abbrev)} 1`;
        return [...prev, { raw: label, parsed: { abbrev, chapter: 1 } }];
      });

      // Scroll both panels to top when book changes
      if (chapterContentRef.current) {
        chapterContentRef.current.scrollTop = 0;
      }
      if (kjvContentRef.current) {
        kjvContentRef.current.scrollTop = 0;
      }

      // Reset scroll sync state
      lastPrimaryScrollPos.current = 0;
    }
  };

  // Handle chapter selection
  const handleChapterSelect = (chapterNum, fromNextChapterButton = false) => {
    console.log("=== handleChapterSelect called ===", {
      chapterNum,
      fromNextChapterButton,
      currentSelectedBook: selectedBook?.abbrev,
      currentSelectedChapter: selectedChapter
    });
    setSelectedChapter(chapterNum);
    console.log("✓ setSelectedChapter called with:", chapterNum);
    setShowCrossRef(null); // Hide any cross-reference popup

    // No need to reset auto-scroll timer here - will be handled in NavigationPlaceholder component


    // Update primary reading
    if (selectedBook) {
      setPrimaryReading({
        book: selectedBook,
        chapter: chapterNum
      });
      setIsViewingCrossRef(false);
    }

    // Auto-add to ref history (only when book changes)
    if (selectedBook) {
      setRefHistory(prev => {
        if (prev.length > 0 && prev[prev.length - 1].parsed.abbrev === selectedBook.abbrev) return prev;
        const label = `${getBookName(selectedBook.abbrev)} ${chapterNum}`;
        return [...prev, { raw: label, parsed: { abbrev: selectedBook.abbrev, chapter: chapterNum } }];
      });
    }

    // Always sync pane 2 to match pane 1 on chapter navigation
    setPane2Book(null);
    setPane2Chapter(null);
    setPane2History([]);

    // Scroll both panels to top when chapter changes
    if (chapterContentRef.current) {
      chapterContentRef.current.scrollTop = 0;
    }
    if (kjvContentRef.current) {
      kjvContentRef.current.scrollTop = 0;
    }
    
    // When navigating between chapters, we want to start at the top of the page
    localStorage.removeItem('mobileScrollPosition');
    setMobileScrollPosition(0);
    
  };

  // Direct book navigation functions for key '1' and '2'
  // eslint-disable-next-line no-unused-vars
  const handlePreviousBook = () => {
    if (!bibleData || !selectedBook) return;
    
    const currentBookIndex = bibleData.findIndex(b => b.abbrev === selectedBook.abbrev);
    if (currentBookIndex !== -1) {
      const prevIndex = currentBookIndex > 0 ? currentBookIndex - 1 : bibleData.length - 1;
      const prevBook = bibleData[prevIndex];
      
      console.log("Direct previous book navigation:", {
        currentBook: selectedBook.abbrev,
        prevBook: prevBook.abbrev
      });
      
      setSelectedBook(prevBook);
      setSelectedChapter(1); // Reset to first chapter
      setShowCrossRef(null); // Hide any cross-reference popup
      
      // Update primary reading
      setPrimaryReading({
        book: prevBook,
        chapter: 1
      });
    }
  };

  // eslint-disable-next-line no-unused-vars
  const handleNextBook = () => {
    if (!bibleData || !selectedBook) return;
    
    const currentBookIndex = bibleData.findIndex(b => b.abbrev === selectedBook.abbrev);
    if (currentBookIndex !== -1) {
      const nextIndex = currentBookIndex < bibleData.length - 1 ? currentBookIndex + 1 : 0;
      const nextBook = bibleData[nextIndex];
      
      console.log("Direct next book navigation:", {
        currentBook: selectedBook.abbrev,
        nextBook: nextBook.abbrev
      });
      
      setSelectedBook(nextBook);
      setSelectedChapter(1); // Reset to first chapter
      setShowCrossRef(null); // Hide any cross-reference popup
      
      // Update primary reading
      setPrimaryReading({
        book: nextBook,
        chapter: 1
      });
    }
  };
  
  // Apply selected translation from dropdown to the secondary pane (pane 2)
  const handleApplySelectedTranslationToPane2 = (translationValue) => {
    // Save current scroll position of right pane
    let currentScroll = 0;
    if (kjvContentRef?.current) {
      try {
        currentScroll = kjvContentRef.current.scrollTop || 0;
        console.log("Saving right pane scroll position before changing translation:", currentScroll);
      } catch (e) {
        console.warn("Error getting right pane scroll position:", e);
      }
    }
    
    // Update the saved state with the new right pane translation but preserve position
    try {
      const savedState = localStorage.getItem('bibleReaderState');
      if (savedState) {
        const parsedState = JSON.parse(savedState);
        
        // Add right pane translation to saved state
        parsedState.rightPaneTranslation = translationValue;
        
        localStorage.setItem('bibleReaderState', JSON.stringify(parsedState));
      }
    } catch (e) {
      console.warn("Error updating bibleReaderState in localStorage:", e);
    }
    
    // Update right pane translation
    setRightPaneTranslation(translationValue);
    
    // Log the change action for debugging
    console.log(`Changed right pane translation to ${translationValue}`);
    
    // Restore scroll position after a longer delay to allow render and content loading
    setTimeout(() => {
      if (kjvContentRef?.current) {
        try {
          // Calculate relative scroll position (percentage)
          const rightPaneHeight = kjvContentRef.current.scrollHeight;
          const relativeScrollPercentage = rightPaneHeight > 0 ? (currentScroll / rightPaneHeight) : 0;
          
          // Apply the same percentage to the new content
          const newScrollPosition = kjvContentRef.current.scrollHeight * relativeScrollPercentage;
          kjvContentRef.current.scrollTop = newScrollPosition;
          
          console.log("Restored right pane scroll to relative position:", relativeScrollPercentage, "actual position:", newScrollPosition);
          
          // Double-check scroll position after a bit more time to ensure content is fully loaded
          setTimeout(() => {
            if (kjvContentRef?.current && kjvContentRef.current.scrollHeight > 0) {
              // Apply the percentage again to make sure it stuck
              const finalScrollPosition = kjvContentRef.current.scrollHeight * relativeScrollPercentage;
              if (Math.abs(kjvContentRef.current.scrollTop - finalScrollPosition) > 10) {
                // Only adjust if significantly different
                kjvContentRef.current.scrollTop = finalScrollPosition;
                console.log("Re-applied scroll position to ensure accuracy:", finalScrollPosition);
              }
            }
          }, 300);
        } catch (e) {
          console.warn("Error restoring right pane scroll position:", e);
        }
      }
    }, 200);
  };

  const handleOpenRhymeBook = (abbrev) => {
    handleBookSelect(abbrev);
    setSelectedDropdownTranslation('en_rhyme.json');
    handleApplySelectedTranslationToPane2('en_rhyme.json');
    setShowFeatureToggleModal(false);
  };

  // From a Bible Rhymes track: open its book AND chapter with Bible Rhyme in pane 2.
  // handleChapterSelect would read a stale selectedBook here, so the chapter is set directly.
  const handleOpenRhymeSongChapter = (abbrev, chapter) => {
    handleOpenRhymeBook(abbrev);
    if (chapter && chapter !== 1) {
      const book = bibleData?.find(b => b.abbrev === abbrev);
      setSelectedChapter(chapter);
      if (book) {
        setPrimaryReading({ book, chapter });
        setIsViewingCrossRef(false);
      }
    }
    setShowRhymeSongsModal(false);
  };
  
  // Apply selected translation from dropdown to the primary pane
  const handleApplySelectedTranslationToPane1 = (translationValue) => {
    // Save current scroll position of primary pane
    let currentScroll = 0;
    if (chapterContentRef?.current) {
      try {
        currentScroll = chapterContentRef.current.scrollTop || 0;
        console.log("Saving primary pane scroll position before changing translation:", currentScroll);
      } catch (e) {
        console.warn("Error getting primary pane scroll position:", e);
      }
    }
    
    // Update the saved state with the new primary pane translation but preserve position
    try {
      const savedState = localStorage.getItem('bibleReaderState');
      if (savedState) {
        const parsedState = JSON.parse(savedState);
        
        // Update primary pane translation in saved state
        parsedState.translation = translationValue;
        
        localStorage.setItem('bibleReaderState', JSON.stringify(parsedState));
      }
    } catch (e) {
      console.warn("Error updating bibleReaderState in localStorage:", e);
    }
    
    // Update primary pane translation
    setSelectedTranslation(translationValue);
    
    // Log the change action for debugging
    console.log(`Changed primary pane translation to ${translationValue}`);
    
    // Restore scroll position after a short delay to allow render
    setTimeout(() => {
      if (chapterContentRef?.current) {
        try {
          // Calculate relative scroll position (percentage)
          const primaryPaneHeight = chapterContentRef.current.scrollHeight;
          const relativeScrollPercentage = primaryPaneHeight > 0 ? (currentScroll / primaryPaneHeight) : 0;
          
          // Apply the same percentage to the new content
          const newScrollPosition = chapterContentRef.current.scrollHeight * relativeScrollPercentage;
          chapterContentRef.current.scrollTop = newScrollPosition;
          
          console.log("Restored primary pane scroll to relative position:", relativeScrollPercentage, "actual position:", newScrollPosition);
        } catch (e) {
          console.warn("Error restoring primary pane scroll position:", e);
        }
      }
    }, 100);
  };
  
  // This is now only used to update the visual selection in the dropdown
  // The actual translation change happens in handleApplySelectedTranslationToPane1
  const handleTranslationChange = (e) => {
    // Just update the dropdown value without changing the actual translation
    const value = e.target.value;
    console.log("Dropdown selection changed to:", value);
    setSelectedDropdownTranslation(value);
    // The actual translation change will happen when the user clicks the "Apply" button
  };


  // Helper: get resolved right-pane verses for a given bookAbbrev + chapter
  const getRightPaneChapterVerses = (bookAbbrev, chapter) => {
    if (nltPsalmsData && bookAbbrev === 'ps') {
      const nltBook = nltPsalmsData.find(b => b.abbrev === 'ps');
      if (nltBook && nltBook.chapters[chapter - 1]) return nltBook.chapters[chapter - 1];
    }
    if (rightPaneBibleData) {
      const rpBook = rightPaneBibleData.find(b => b.abbrev === bookAbbrev);
      if (rpBook && rpBook.chapters[chapter - 1]) return rpBook.chapters[chapter - 1];
    }
    return null;
  };

  // While "Selected only" is on (and signed in to Dropbox), the commentary modal steps through the checked verses only
  const verseModalNeighbors = () => {
    if (!verseModalData || !dropboxAccessToken || !showSelectedOnly) return { prev: undefined, next: undefined };
    const list = selectedVerses[`${verseModalData.bookAbbrev}-${verseModalData.chapter}`] || [];
    const cur = verseModalData.verseNumber;
    const before = list.filter(v => v < cur);
    return { prev: before.length ? before[before.length - 1] : null, next: list.find(v => v > cur) ?? null };
  };

  const handleVerseModalNavigate = (newVerseNumber) => {
    if (!verseModalData) return;
    const { bookAbbrev, chapter } = verseModalData;
    const verses = getRightPaneChapterVerses(bookAbbrev, chapter);
    if (!verses || newVerseNumber < 1 || newVerseNumber > verses.length) return;
    const raw = verses[newVerseNumber - 1];
    const verseStr = typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw));
    setVerseModalData({
      verseLabel: `${getBookName(bookAbbrev)} ${chapter}:${newVerseNumber}`,
      verseText: verseStr,
      bookAbbrev,
      chapter,
      verseNumber: newVerseNumber,
    });
  };

  const handleVerseModalNextChapter = () => {
    if (!verseModalData) return;
    const { bookAbbrev, chapter } = verseModalData;
    const totalCh = selectedBook?.chapters?.length || 0;
    if (chapter >= totalCh) return;
    const nextCh = chapter + 1;
    handleChapterSelect(nextCh, true);
    const verses = getRightPaneChapterVerses(bookAbbrev, nextCh);
    const raw = verses?.[0];
    const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
    setVerseModalData({
      verseLabel: `${getBookName(bookAbbrev)} ${nextCh}:1`,
      verseText: verseStr,
      bookAbbrev,
      chapter: nextCh,
      verseNumber: 1,
    });
  };

  const verseModalTotalVerses = (() => {
    if (!verseModalData) return 0;
    const verses = getRightPaneChapterVerses(verseModalData.bookAbbrev, verseModalData.chapter);
    return verses ? verses.length : 0;
  })();

  // 'c' key: open commentary for topmost visible verse (dispatched from keydown handler)
  useEffect(() => {
    const handler = (e) => {
      const { verseNumber: topVerse } = e.detail;
      const abbrev = selectedBook?.abbrev;
      if (!abbrev || !selectedChapter) return;
      const verses = getRightPaneChapterVerses(abbrev, selectedChapter);
      const raw = verses?.[topVerse - 1];
      const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
      setVerseModalData({
        verseLabel: `${getBookName(abbrev)} ${selectedChapter}:${topVerse}`,
        verseText: verseStr,
        bookAbbrev: abbrev,
        chapter: selectedChapter,
        verseNumber: topVerse,
        totalVerses: verses?.length || null,
      });
    };
    window.addEventListener('openVerseCommentaryAtVerse', handler);
    return () => window.removeEventListener('openVerseCommentaryAtVerse', handler);
  }, [selectedBook, selectedChapter, getRightPaneChapterVerses, getBookName]);


  // Handle clicking a Strong's number — load index + dictionary if needed, show concordance in pane 2
  const handleStrongsClick = useCallback(async (strongsNum) => {
    const baseUrl = getBaseUrl();
    let idx = strongsIndex;
    let dict = strongsDictionary;

    const [idxResult, dictResult] = await Promise.all([
      idx ? Promise.resolve(idx) : fetch(`${baseUrl}/strongsIndex.json`).then(r => r.json()).catch(() => null),
      dict ? Promise.resolve(dict) : fetch(`${baseUrl}/strongsDictionary.json`).then(r => r.json()).catch(() => null),
    ]);

    if (!idx && idxResult) { idx = idxResult; setStrongsIndex(idxResult); }
    if (!dict && dictResult) { dict = dictResult; setStrongsDictionary(dictResult); }

    if (!idx) return;
    const refs = idx[strongsNum];
    if (refs && refs.length > 0) {
      const def = dict ? dict[strongsNum] : null;
      setStrongsConcordance({ number: strongsNum, refs, def });
    }
  }, [strongsIndex, strongsDictionary]);

  // Render verse text with clickable Strong's numbers
  const renderWithStrongs = useCallback((text, showGlosses) => {
    if (!text) return text;
    // Match patterns like (H430) or (Hb/H7225) or (Hc/Hd/H776)
    const regex = /\(([^)]*?(H\d+))\)/g;
    const parts = [];
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        const before = text.substring(lastIndex, match.index);
        parts.push(before);
      }
      const fullMatch = match[0]; // e.g. (Hc/H853)
      const strongsNum = match[2]; // e.g. H853
      if (showGlosses) {
        parts.push(
          <button
            key={match.index}
            onClick={(e) => { e.stopPropagation(); handleStrongsClick(strongsNum); }}
            className="text-purple-500 hover:text-purple-700 hover:underline"
            style={{ fontSize: '0.75em', cursor: 'pointer', background: 'none', border: 'none', padding: 0 }}
            title={`Look up ${strongsNum}`}
          >
            ({match[1]})
          </button>
        );
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }
    return parts.length > 0 ? parts : text;
  }, [handleStrongsClick]);

  // Handle selecting a position from Firebase
  const handleFirebasePositionSelect = async (key) => {
    if (!key) {
      console.warn('Position select aborted: No position key selected');
      return;
    }

    try {
      setFirebaseLoading(true);
      
      // Get the reference to the specific position
      const positionRef = ref(database, `${theVocabDatabaseName}/${key}`);
      const snapshot = await get(positionRef);
      
      if (snapshot.exists()) {
        // Parse the position data
        const positionData = JSON.parse(snapshot.val());
        
        if (positionData && positionData.bookAbbrev) {
          // Find the book in Bible data
          const book = bibleData.find(b => b.abbrev === positionData.bookAbbrev);
          
          if (book) {
            // Keep the current translation - that's the main change
            const currentTranslation = selectedTranslation;
            
            // Update selected book and chapter
            setSelectedBook(book);
            setSelectedChapter(positionData.chapter || 1);
            setPrimaryReading({
              book: book,
              chapter: positionData.chapter || 1
            });
            setIsViewingCrossRef(false);
            
            // Update the stored state with current translation
            try {
              const stateToSave = {
                bookAbbrev: positionData.bookAbbrev,
                chapter: positionData.chapter || 1,
                translation: currentTranslation, // Keep current translation
                primaryReading: {
                  bookAbbrev: positionData.bookAbbrev,
                  chapter: positionData.chapter || 1
                },
                isViewingCrossRef: false,
                stickyPane
              };
              localStorage.setItem('bibleReaderState', JSON.stringify(stateToSave));
            } catch (e) {
              console.warn("Error updating state in localStorage:", e);
            }
            
            // Scroll both panels to top
            if (chapterContentRef.current) {
              chapterContentRef.current.scrollTop = 0;
            }
            if (kjvContentRef.current) {
              kjvContentRef.current.scrollTop = 0;
            }
            
            // Reset scroll sync state
            lastPrimaryScrollPos.current = 0;
                  
            // Log success message instead of showing alert
            console.log(`Position loaded: ${getBookName(positionData.bookAbbrev)} ${positionData.chapter || 1}`);
          } else {
            console.warn(`Book '${positionData.bookAbbrev}' not found in the current Bible data.`);
          }
        } else {
          console.warn('Invalid position data format.');
        }
      } else {
        console.warn('No position data found for the selected key.');
      }
      
      setFirebaseLoading(false);
    } catch (error) {
      console.error('Error loading position from Firebase:', error);
      console.warn(`Error loading position: ${error.message}`);
      setFirebaseLoading(false);
    }
  };

  // Handle saving a position to Firebase
  const handleFirebasePositionSave = async (key, positionData) => {
    if (!key) {
      console.warn('Save aborted: No position key selected');
      return;
    }

    try {
      setFirebaseLoading(true);
      
      // Get the reference to the specific position
      const positionRef = ref(database, `${theVocabDatabaseName}/${key}`);
      
      // Save the position data
      await set(positionRef, positionData);
      
      // Log success instead of showing alert
      console.log(`Position saved to key ${key.split('-')[0]}`);
      setFirebaseLoading(false);
    } catch (error) {
      console.error('Error saving position to Firebase:', error);
      setFirebaseLoading(false);
    }
  };

  // Get translation short name for display
  const getTranslationShortName = (translationId) => {
    const translationMap = {
      'en_kjv.json': 'KJV',
      'en_web.json': 'WEB',
      'en_bbe.json': 'BBE',
      'zh_cuv.json': 'CUV',
      'zh_cuv_no_space.json': 'CUV',
      'es_rvr.json': 'RVR',
      'fr_apee.json': 'APEE',
      'ko_ko.json': 'KO',
      'he_heb_no_strong.json': 'HEB',
      'he_heb_strong.json': 'HEB-Strong',
      'he_heb_nikkud.json': 'HEB-Nikkud',
      'en_rhyme.json': 'Rhyme'
    };
    
    return translationMap[translationId] || translationId.split('_')[1].split('.')[0].toUpperCase();
  };
  
  // Get the BibleGateway audio URL for a given book and chapter
  const getAudioUrl = (bookAbbrev, chapter) => {
    // Map from our book abbreviations to BibleGateway format
    const bgAbbrevMap = {
      'gn': 'Gen',
      'ex': 'Exod',
      'lv': 'Lev',
      'nm': 'Num',
      'dt': 'Deut',
      'js': 'Josh',
      'jud': 'Judg',
      'rt': 'Ruth',
      '1sm': '1Sam',
      '2sm': '2Sam',
      '1kgs': '1Kgs',
      '2kgs': '2Kgs',
      '1ch': '1Chr',
      '2ch': '2Chr',
      'ezr': 'Ezra',
      'ne': 'Neh',
      'et': 'Esth',
      'job': 'Job',
      'ps': 'Ps',
      'prv': 'Prov',
      'ec': 'Eccl',
      'so': 'Song',
      'is': 'Isa',
      'jr': 'Jer',
      'lm': 'Lam',
      'ez': 'Ezek',
      'dn': 'Dan',
      'ho': 'Hos',
      'jl': 'Joel',
      'am': 'Amos',
      'ob': 'Obad',
      'jn': 'Jonah',
      'mi': 'Mic',
      'na': 'Nah',
      'hk': 'Hab',
      'zp': 'Zeph',
      'hg': 'Hag',
      'zc': 'Zech',
      'ml': 'Mal',
      'mt': 'Matt',
      'mk': 'Mark',
      'lk': 'Luke',
      'jo': 'John',
      'act': 'Acts',
      'rm': 'Rom',
      '1co': '1Cor',
      '2co': '2Cor',
      'gl': 'Gal',
      'eph': 'Eph',
      'ph': 'Phil',
      'cl': 'Col',
      '1ts': '1Thess',
      '2ts': '2Thess',
      '1tm': '1Tim',
      '2tm': '2Tim',
      'tt': 'Titus',
      'phm': 'Phlm',
      'hb': 'Heb',
      'jm': 'Jas',
      '1pe': '1Pet',
      '2pe': '2Pet',
      '1jo': '1John',
      '2jo': '2John',
      '3jo': '3John',
      'jd': 'Jude',
      're': 'Rev'
    };
    
    // Get the BibleGateway abbreviation
    const bgAbbrev = bgAbbrevMap[bookAbbrev] || bookAbbrev;
    
    // Construct the URL
    return `https://www.biblegateway.com/audio/mclean/kjv/${bgAbbrev}.${chapter}`;
  };
  
  // Get chapter text to send to the clipboard for a given book and chapter
  const getClipUrl = (bookAbbrev, chapter) => {
    // Map from our book abbreviations to full book names
    const bgAbbrevMapForMp3 = {
      'gn': 'Genesis',
      'ex': 'Exodus',
      'lv': 'Leviticus',
      'nm': 'Numbers',
      'dt': 'Deuteronomy',
      'js': 'Joshua',
      'jud': 'Judges',
      'rt': 'Ruth',
      '1sm': '1Samuel',
      '2sm': '2Samuel',
      '1kgs': '1Kings',
      '2kgs': '2Kings',
      '1ch': '1Chronicles',
      '2ch': '2Chronicles',
      'ezr': 'Ezra',
      'ne': 'Nehemiah',
      'et': 'Esther',
      'job': 'Job',
      'ps': 'Psalms',
      'prv': 'Proverbs',
      'ec': 'Ecclesiastes',
      'so': 'Song',
      'is': 'Isaiah',
      'jr': 'Jeremiah',
      'lm': 'Lamentations',
      'ez': 'Ezekiel',
      'dn': 'Daniel',
      'ho': 'Hosea',
      'jl': 'Joel',
      'am': 'Amos',
      'ob': 'Obadiah',
      'jn': 'Jonah',
      'mi': 'Micah',
      'na': 'Nahum',
      'hk': 'Habakkuk',
      'zp': 'Zephaniah',
      'hg': 'Haggai',
      'zc': 'Zechariah',
      'ml': 'Malachi',
      'mt': 'Matthew',
      'mk': 'Mark',
      'lk': 'Luke',
      'jo': 'John',
      'act': 'Acts',
      'rm': 'Romans',
      '1co': '1Corinthians',
      '2co': '2Corinthians',
      'gl': 'Galatians',
      'eph': 'Ephesians',
      'ph': 'Philippians',
      'cl': 'Colossians',
      '1ts': '1Thessalonians',
      '2ts': '2Thessalonians',
      '1tm': '1Timothy',
      '2tm': '2Timothy',
      'tt': 'Titus',
      'phm': 'Philemon',
      'hb': 'Hebrews',
      'jm': 'James',
      '1pe': '1Peter',
      '2pe': '2Peter',
      '1jo': '1John',
      '2jo': '2John',
      '3jo': '3John',
      'jd': 'Jude',
      're': 'Revelation'
    };
    
    // Get the full book name
    const bookName = bgAbbrevMapForMp3[bookAbbrev] || bookAbbrev;
    
    // Construct the clipboard text in the format "Open_VLC BookName/BookNameChapter.mp3"
    return `Open_VLC ${bookName}/${bookName}${chapter}.mp3`;
  };

  // If still loading
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-100">
        <div className="text-center">
          <div className="text-4xl font-bold mb-4">Loading Bible Data...</div>
          <div className="animate-pulse bg-blue-500 h-4 w-96 rounded"></div>
        </div>
      </div>
    );
  }
  
  // If there was an error
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-red-100 p-4">
        <div className="text-center text-red-600 max-w-2xl">
          <div className="text-3xl font-bold mb-4">Error</div>
          <div className="mb-4 text-xl">{error}</div>
          
          {/* Add debugging information */}
          <div className="text-left mt-4 p-4 bg-white rounded-md shadow border border-red-200">
            <h3 className="font-bold mb-2 text-xl">Debugging Information:</h3>
            <p>Current hostname: {window.location.hostname}</p>
            <p>Current path: {window.location.pathname}</p>
            <p>Base URL used: {getBaseUrl()}</p>
            <p>Expected Bible data URL: {getBaseUrl()}/{selectedTranslation}</p>
            <p className="mt-2 text-base">
              This could be caused by missing data files. Make sure your Bible data files
              ({selectedTranslation} and crossRefs.json) are in the correct location for the current 
              environment (local or GitHub Pages).
            </p>
            
            <div className="mt-4 p-3 bg-gray-100 rounded-md text-gray-800 text-base">
              <p className="font-bold">Vercel Deployment Tips:</p>
              <ul className="list-disc pl-5 mt-2">
                <li>Verify that JSON files were copied to the build directory during build</li>
                <li>Check that vercel.json has the correct content type headers</li>
                <li>Try accessing the JSON files directly: <a href={`/${selectedTranslation}`} target="_blank" rel="noreferrer" className="underline">/{selectedTranslation}</a></li>
                <li>Look at network requests in browser developer tools</li>
                <li>Consider manually uploading JSON files using the Vercel dashboard</li>
              </ul>
            </div>
          </div>
          
          {/* Add direct link to try loading JSON*/}
          <div className="mt-4 flex flex-wrap justify-center space-x-4">
            <a 
              href={window.location.hostname === 'localhost' 
                ? `http://localhost:3001/${selectedTranslation}` 
                : `/${selectedTranslation}`} 
              target="_blank"
              rel="noreferrer"
              className="px-5 py-3 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors text-xl"
            >
              Test {selectedTranslation}
            </a>
            <a 
              href={window.location.hostname === 'localhost' 
                ? "http://localhost:3001/crossRefs.json" 
                : "/crossRefs.json"} 
              target="_blank"
              rel="noreferrer"
              className="px-5 py-3 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors text-xl"
            >
              Test crossRefs.json
            </a>
            <a 
              href={window.location.hostname === 'localhost' 
                ? `http://localhost:3001/api/json/${selectedTranslation}` 
                : `/api/json/${selectedTranslation}`} 
              target="_blank"
              rel="noreferrer"
              className="mt-2 px-5 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-xl"
            >
              Test API {selectedTranslation}
            </a>
            <a 
              href={window.location.hostname === 'localhost' 
                ? "http://localhost:3001/api/list-files" 
                : "/api/list-files"} 
              target="_blank"
              rel="noreferrer"
              className="mt-2 px-5 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors text-xl"
            >
              Diagnostics
            </a>
          </div>
          
          {/* Retry button */}
          <button 
            onClick={() => window.location.reload()}
            className="mt-4 px-5 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-xl"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  // Map Hebrew book abbreviations to KJV abbreviations
  const getKjvBookAbbrev = (hebrewAbbrev) => {
    const abbrevMap = {
      'ge': 'gn',
      // Add mappings for other books as needed
    };
    
    return abbrevMap[hebrewAbbrev] || hebrewAbbrev;
  };
  

  // Main render
  return (
    <div className={`flex h-screen ${isDarkMode ? 'bg-gray-800' : isSepiaMode ? '' : 'bg-gray-100'}`} style={isSepiaMode ? { backgroundColor: '#f4ecd8', color: '#5a5a5a' } : {}}>
      {/* Reading guide ruler */}
      {readingGuide && (
        <div
          ref={readingGuideRef}
          style={{
            position: 'fixed', left: 0, right: 0, height: rulerHeight,
            background: 'rgba(255, 165, 0, 0.7)',
            boxShadow: '0 0 10px rgba(255, 165, 0, 0.5)',
            pointerEvents: 'none', zIndex: 9999,
          }}
        />
      )}
      {/* Book Selection Sidebar - Hidden on Mobile and Tablet */}
      {showSidebar && (
        <div className={`${isMobileView || isTabletView ? 'absolute z-10 h-full' : 'w-80'} ${isDarkMode ? 'bg-gray-800 text-white border-r border-gray-700' : isSepiaMode ? 'border-r border-gray-300' : 'bg-white border-r border-gray-200'} overflow-y-auto`} style={isSepiaMode ? { backgroundColor: '#efe6d0', color: '#5a5a5a' } : {}}>
          <div className="p-2 border-b border-gray-200 flex justify-between items-center">
            <h2 className="text-lg font-semibold flex items-center">
              <Book className="mr-1 h-4 w-4" />
              Bible Books
            </h2>
            {/* Allow hiding sidebar in all views */}
            <button 
              onClick={() => setShowSidebar(false)}
              className="p-1 rounded-full hover:bg-gray-200 focus:outline-none"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div ref={sidebarScrollRef} className="overflow-y-auto h-full">
            {bibleData && bibleData.map((book, index) => (
              <button
                key={book.abbrev}
                onClick={() => {
                  handleBookSelect(book.abbrev);
                  // Always close sidebar after book selection
                  setShowSidebar(false);
                }}
                className={`w-full text-left px-6 py-3 hover:bg-gray-100 text-xl ${
                  selectedBook && selectedBook.abbrev === book.abbrev ? 'bg-blue-100 font-medium' : ''
                }`}
              >
                {(() => {
                  const bookName = book.book || getBookName(book.abbrev);
                  const keyMappings = {
                    'Genesis': '(a)',
                    'Joshua': '(s)', 
                    'Job': '(f)',
                    'Isaiah': '(g)',
                    'Matthew': '(h)',
                    'Acts': '(i)',
                    'Romans': '(j)',
                    'Hebrews': '(k)',
                    'Colossians': '(c)'
                  };
                  return keyMappings[bookName] ? `${index + 1}. ${bookName} ${keyMappings[bookName]}` : `${index + 1}. ${bookName}`;
                })()}
              </button>
            ))}
          </div>
        </div>
      )}
      
      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar with Navigation and Chapter Selection */}
        <div className={`${isDarkMode ? 'bg-gray-800 text-white border-b border-gray-700' : isSepiaMode ? 'border-b border-gray-300' : 'bg-white border-b border-gray-200'} p-1 flex flex-wrap items-center justify-between`} style={isSepiaMode ? { backgroundColor: '#efe6d0', color: '#5a5a5a' } : {}}>
          <div className="flex items-center space-x-2">
            {/* Sidebar toggle button for mobile, tablet and full screen */}
            {!showSidebar && (
              <button
                onClick={() => setShowSidebar(true)}
                className="flex items-center justify-center p-2 rounded-md text-gray-700 hover:bg-gray-100"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>

              </button>
            )}

            {/* Feature toggle gear button */}
            <button
              onClick={() => setShowFeatureToggleModal(true)}
              className="flex items-center justify-center p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"
              style={{ color: isDarkMode ? '#cbd5e1' : '#6b7280' }}
              title="Toggle visible buttons"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.573-1.066z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>

            {/* Memorize button */}
            {isFeatureVisible('memorize') && (
              <button
                onClick={() => {
                  const pane = kjvContentRef.current;
                  if (!pane || !selectedBook || !selectedChapter) return;
                  const paneRect = pane.getBoundingClientRect();
                  let topVerse = 1;
                  for (let i = 1; i <= 200; i++) {
                    const el = document.getElementById(`right-pane-verse-${i}`);
                    if (!el) break;
                    if (el.getBoundingClientRect().bottom > paneRect.top + 40) { topVerse = i; break; }
                  }
                  const abbrev = selectedBook.abbrev;
                  const chapterVerses = getRightPaneChapterVerses(abbrev, selectedChapter);
                  const raw = chapterVerses?.[topVerse - 1];
                  const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
                  const bkName = getBookName(abbrev);
                  setMemorizeModalData({
                    verseLabel: `${bkName} ${selectedChapter}:${topVerse}`,
                    verseText: verseStr,
                    bookAbbrev: abbrev,
                    chapter: selectedChapter,
                    verseNumber: topVerse,
                    bookName: bkName,
                    chapterVerses,
                  });
                }}
                className={`px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-blue-700 text-white hover:bg-blue-600' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
                title="Memorize current verse"
              >
                Memorize(i)
              </button>
            )}

            {/* Chinese word-by-word breakdown (CUV) */}
            <button
              onClick={() => {
                if (!selectedBook || !selectedChapter) return;
                setChineseBreakdownData({ bookName: getBookName(selectedBook.abbrev), chapter: selectedChapter, verseNumber: 1 });
              }}
              className={`px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-blue-700 text-white hover:bg-blue-600' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
              title="Chinese word-by-word breakdown"
            >
              中文
            </button>

            {/* Song .txt memorize */}
            <>
              <input
                ref={songFileInputRef}
                type="file"
                accept=".txt"
                style={{ display: 'none' }}
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = ev => {
                    const sections = parseSongTxt(ev.target.result || '');
                    setSongMemorizeData({
                      sections,
                      songTitle: file.name.replace(/\.txt$/i, ''),
                    });
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => songFileInputRef.current?.click()}
                className={`px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-purple-700 text-white hover:bg-purple-600' : 'bg-purple-600 text-white hover:bg-purple-700'}`}
                title="Load a song .txt file to memorize"
              >
                Song .txt
              </button>
              {songMemorizeData && (
                <button
                  onClick={() => setSongMemorizeData(s => ({ ...s }))}
                  className={`px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-purple-900 text-purple-200 hover:bg-purple-800' : 'bg-purple-100 text-purple-800 hover:bg-purple-200'}`}
                  title={`Reopen: ${songMemorizeData.songTitle}`}
                >
                  ♪ {songMemorizeData.songTitle.slice(0, 18)}{songMemorizeData.songTitle.length > 18 ? '…' : ''}
                </button>
              )}
            </>

            {/* Commentary button */}
            {isFeatureVisible('commentary') && (
              <button
                onClick={() => {
                  const pane = kjvContentRef.current;
                  if (!pane) return;
                  const paneRect = pane.getBoundingClientRect();
                  let topVerse = 1;
                  for (let i = 1; i <= 200; i++) {
                    const el = document.getElementById(`right-pane-verse-${i}`);
                    if (!el) break;
                    if (el.getBoundingClientRect().bottom > paneRect.top + 40) { topVerse = i; break; }
                  }
                  // Link out to the commentary site: /commentary?<book>&<chapter>:<verse>
                  const activeBook = pane2Book || selectedBook;
                  const activeChapter = pane2Chapter || selectedChapter;
                  if (!activeBook || !activeChapter) return;
                  const bookToken = getBookName(activeBook.abbrev).toLowerCase().replace(/\s+/g, '');
                  window.open(`https://commentary-rust.vercel.app/commentary?${bookToken}&${activeChapter}:${topVerse}`, '_blank', 'noopener');
                }}
                className={`px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-amber-600 text-white hover:bg-amber-500' : 'bg-amber-500 text-white hover:bg-amber-600'}`}
                title="Open commentary for current verse (new tab)"
              >
                Commentary
              </button>
            )}

            {/* Hints button */}
            {isFeatureVisible('hints') && (
              <button
                onClick={() => setShowHintsModal(true)}
                className={`px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-teal-600 text-white hover:bg-teal-500' : 'bg-teal-500 text-white hover:bg-teal-600'}`}
                title="Keyboard shortcut hints"
              >
                Hints
              </button>
            )}

            {/* Current book name next to gear */}
            {selectedBook && (
              <span className={`text-sm font-semibold ${isDarkMode ? 'text-gray-200' : 'text-gray-700'}`}>{selectedBook.book || getBookName(selectedBook.abbrev)}</span>
            )}

            {/* Language cycle + open buttons */}
            {(() => {
              const langOptions = ['en', 'cant', 'chin', 'heb', 'span', 'fr'];
              const langColors = {
                cant: 'bg-amber-500 hover:bg-amber-600',
                chin: 'bg-green-500 hover:bg-green-600',
                heb: 'bg-indigo-500 hover:bg-indigo-600',
                span: 'bg-orange-500 hover:bg-orange-600',
                fr: 'bg-blue-600 hover:bg-blue-700',
              };
              const isOpen = showVerseGrid || showSpanishGrid || showHebrewGrid || showFrenchGrid;
              const cycleLang = () => {
                const idx = langOptions.indexOf(sidebarLang);
                const next = langOptions[(idx + 1) % langOptions.length];
                setSidebarLang(next);
              };
              const toggleOpen = () => {
                if (isOpen) {
                  setShowVerseGrid(false);
                  setShowSpanishGrid(false);
                  setShowHebrewGrid(false);
                  setShowFrenchGrid(false);
                } else {
                  const lang = sidebarLang || 'cant';
                  setSidebarLang(lang);
                  setShowVerseGrid(lang === 'cant' || lang === 'chin');
                  setShowSpanishGrid(lang === 'span');
                  setShowHebrewGrid(lang === 'heb');
                  setShowFrenchGrid(lang === 'fr');
                }
              };
              const label = sidebarLang || 'cant';
              const colorClass = langColors[label];
              return null; /* Language cycle + open buttons hidden */
            })()}
            
            
            {selectedBook && (
              <div className="flex items-center">
                <span className="mr-1 text-sm">Ch:</span>
                <select
                  value={selectedChapter}
                  onChange={(e) => handleChapterSelect(parseInt(e.target.value))}
                  className={`border ${isDarkMode ? 'border-gray-600 bg-gray-700 text-white' : 'border-gray-300 bg-white'} rounded px-1 py-0 text-sm w-12`}
                >
                  {selectedBook && selectedBook.chapters && selectedBook.chapters.map((_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1}
                    </option>
                  ))}
                </select>

                {isFeatureVisible('copyChapters') && (
                  <button
                    onClick={() => setShowCopyChaptersModal(true)}
                    className={`ml-2 px-2 py-0.5 rounded text-xs font-semibold ${isDarkMode ? 'bg-blue-600 text-white hover:bg-blue-500' : 'bg-blue-500 text-white hover:bg-blue-600'}`}
                    title="Copy chapters from this book (Shift+C); Bible text is always WEB"
                  >
                    Copy chapters
                  </button>
                )}

                {/* Pane 2 translation picker */}
                <div className="relative">
                  <button
                    onClick={() => setShowPane2TranslationPicker(prev => !prev)}
                    className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-orange-500 text-white hover:bg-orange-600 font-semibold"
                    title="Pick pane 2 translation"
                  >
                    2:{(() => {
                      const id = rightPaneTranslation;
                      if (!id) return '?';
                      const idx = translations.findIndex(t => t.id === id);
                      const keyNum = idx >= 0 ? `(${idx + 1})` : '';
                      if (id.includes('kjv')) return `kjv${keyNum}`;
                      if (id.includes('web')) return `web${keyNum}`;
                      if (id.includes('cuv')) return `cuv${keyNum}`;
                      if (id.includes('rvr')) return `rvr${keyNum}`;
                      if (id.includes('he_heb')) return `heb${keyNum}`;
                      if (id.includes('apee')) return `apee${keyNum}`;
                      if (id.includes('bsb')) return `bsb${keyNum}`;
                      if (id.includes('rhyme')) return `rhyme${keyNum}`;
                      return (id.split('_')[1] || id) + keyNum;
                    })()}
                  </button>
                  {showPane2TranslationPicker && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowPane2TranslationPicker(false)} />
                      <div className={`absolute left-0 top-full mt-1 z-50 rounded shadow-lg border min-w-[200px] ${isDarkMode ? 'bg-gray-800 border-gray-600' : 'bg-white border-gray-200'}`}>
                        {translations.map((t, idx) => (
                          <button
                            key={t.id}
                            onClick={() => {
                              setSelectedDropdownTranslation(t.id);
                              setTimeout(() => {
                                try { handleApplySelectedTranslationToPane2(t.id); } catch (e) { console.warn('Error applying translation:', e); }
                              }, 150);
                              setShowPane2TranslationPicker(false);
                            }}
                            className={`block w-full text-left px-3 py-1.5 text-sm hover:bg-orange-100 ${isDarkMode ? 'text-white hover:bg-gray-700' : 'text-gray-800'} ${t.id === rightPaneTranslation ? 'font-bold bg-orange-50' + (isDarkMode ? ' !bg-gray-700' : '') : ''}`}
                          >
                            <span className="inline-block w-5 text-orange-500 font-bold">({idx + 1})</span> {t.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Story Button */}
                {isFeatureVisible('search') && <button
                  onClick={() => { loadStorytimeForCurrent(); setStoryIntroTab('story'); setShowSearchModal(true); setSearchStartRef(''); }}
                  className="ml-1 px-3 py-1 rounded focus:outline-none text-sm bg-teal-500 text-white hover:bg-teal-600 font-semibold inline-flex items-center gap-1"
                  title="Story (Esc)"
                >
                  Story
                </button>}

                {/* WEB / Rhyme toggle */}
                {/* Next Chapter Button (top bar) - hidden */}

                {/* Read Full Chapter TTS Button — moved to TTS hidden controls */}

                {/* Rhyme Modal Button */}
                {isFeatureVisible('rhyme') && <button
                  onClick={() => setShowRhymeModal(true)}
                  className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-pink-500 text-white hover:bg-pink-600 font-semibold ${isRhymeAudioPlaying ? 'ring-2 ring-white ring-offset-1 ring-offset-pink-500' : ''}`}
                  title="Open Rhyme audio player"
                >
                  {isRhymeAudioPlaying ? 'Rhyme ♪' : 'Rhyme ▶'}
                </button>}

                {/* Story Time audio & extras (detects pane 2 book) */}
                {isFeatureVisible('storyAudio') && storytimeData && selectedBook && (
                  <>
                  <button
                    onClick={handleStorytimeAudioToggle}
                    className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${
                      isStorytimeAudioPlaying
                        ? 'bg-red-200 text-red-800 hover:bg-red-300'
                        : 'bg-green-200 text-green-800 hover:bg-green-300'
                    }`}
                    title={isStorytimeAudioPlaying ? 'Pause Story Time audio' : 'Play Story Time audio'}
                  >
                    {isStorytimeAudioPlaying ? '⏸' : '▶'}
                  </button>
                  <button
                    onClick={() => {
                      const activeBook = pane2Book || selectedBook;
                      if (!activeBook || !storytimeData) return;
                      const bookName = abbrevToBookName[activeBook.abbrev] || activeBook.abbrev;
                      const maxChapters = activeBook.chapters ? activeBook.chapters.length : 999;
                      const input = prompt(`Copy Story Time chapters for ${bookName} (${maxChapters} chapters)\nEnter range (e.g. 1-10):`);
                      if (!input) return;
                      const match = input.trim().match(/^(\d+)\s*-\s*(\d+)$/);
                      if (!match) { alert('Please enter a range like 1-10'); return; }
                      const start = parseInt(match[1], 10);
                      const end = parseInt(match[2], 10);
                      if (start < 1 || end < start || end > maxChapters) { alert(`Invalid range. ${bookName} has chapters 1-${maxChapters}.`); return; }
                      const parts = [];
                      const missing = [];
                      for (let ch = start; ch <= end; ch++) {
                        const key = `${bookName} ${ch}`;
                        const story = storytimeData[key];
                        if (story) {
                          parts.push(story);
                        } else {
                          missing.push(ch);
                        }
                      }
                      if (parts.length === 0) { alert(`No Story Time data found for ${bookName} chapters ${start}-${end}.`); return; }
                      navigator.clipboard.writeText(parts.join('\n\n'))
                        .then(() => {
                          let msg = `Copied ${parts.length} chapter(s) of ${bookName} (${start}-${end}) to clipboard.`;
                          if (missing.length > 0) msg += `\nMissing chapters: ${missing.join(', ')}`;
                          alert(msg);
                        })
                        .catch(err => alert('Failed to copy: ' + err));
                    }}
                    className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold bg-blue-500 text-white hover:bg-blue-600"
                    title="Copy chapters of current book to clipboard"
                  >
                    Chp📋
                  </button>
                  </>
                )}

                {/* Reading Ruler Toggle Button + Size Adjuster */}
                {isFeatureVisible('ruler') && <span className="ml-1 flex items-center gap-0.5">
                  <button
                    onClick={() => setReadingGuide(prev => { const next = !prev; localStorage.setItem('readingGuide', next); return next; })}
                    className={`px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${readingGuide ? 'bg-orange-500 text-white hover:bg-orange-600' : 'bg-gray-400 text-white hover:bg-gray-500'}`}
                    title="Toggle reading ruler (u)"
                  >
                    📏 (u)
                  </button>
                  <span className="text-xs text-gray-500 mx-0.5">:</span>
                  <button
                    onClick={() => setRulerHeight(h => { const next = Math.max(1, h - 1); localStorage.setItem('rulerHeight', next); return next; })}
                    className="px-1.5 py-0.5 rounded focus:outline-none text-xs font-semibold bg-orange-200 text-orange-800 hover:bg-orange-300"
                    title="Decrease ruler height"
                  >− (u)</button>
                  <button
                    onClick={() => setRulerHeight(h => { const next = Math.min(40, h + 1); localStorage.setItem('rulerHeight', next); return next; })}
                    className="px-1.5 py-0.5 rounded focus:outline-none text-xs font-semibold bg-orange-200 text-orange-800 hover:bg-orange-300"
                    title="Increase ruler height"
                  >+</button>
                </span>}

                {/* Collection Modal Button */}
                {isFeatureVisible('col') && <button
                  onClick={() => { setExpandedCollection(lastCollectionClick.collection); setShowCollectionModal(true); }}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-purple-500 text-white hover:bg-purple-600 font-semibold"
                  title="Select a verse collection"
                >
                  Groupings
                </button>}

                {/* Repeat Modal Button */}
                {isFeatureVisible('repeat') && <button
                  onClick={() => setShowRepeatModal(true)}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-teal-500 text-white hover:bg-teal-600 font-semibold"
                  title="Paste text and have it read aloud"
                >
                  Repeat
                </button>}

                {/* Pane 1 Verse Modal Button */}
                {isFeatureVisible('pane1Verse') && <button
                  onClick={() => setShowPane1VerseModal(true)}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-cyan-500 text-white hover:bg-cyan-600 font-semibold"
                  title="Show pane 1 translation of last copied pane 2 verses"
                >
                  P1 Verse
                </button>}

                {/* Snippets Modal Button */}
                {isFeatureVisible('snippets') && <button
                  onClick={() => setShowSnippetsModal(true)}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-indigo-500 text-white hover:bg-indigo-600 font-semibold"
                  title="Save and copy text snippets"
                >
                  Snippets
                </button>}

                {/* Outline Modal Button */}
                {isFeatureVisible('outline') && <button
                  onClick={() => setShowOutlineModal(prev => !prev)}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-amber-700 text-white hover:bg-amber-800 font-semibold"
                  title="Sentence outline of current chapter (o)"
                >
                  Outline(o)
                </button>}

                {/* Bible Intro Modal Button */}
                {isFeatureVisible('intro') && <button
                  onClick={() => { loadStorytimeForCurrent(); setStoryIntroTab('intro'); setShowSearchModal(true); setSearchStartRef(''); }}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-teal-600 text-white hover:bg-teal-700 font-semibold"
                  title="Book introduction and outline (i)"
                >
                  Intro(i)
                </button>}

                {/* Chapter Summary Modal Button */}
                {isFeatureVisible('summary') && <button
                  onClick={() => { setStoryIntroTab('summary'); setShowSearchModal(true); setSearchStartRef(''); }}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-violet-600 text-white hover:bg-violet-700 font-semibold"
                  title="Chapter summary and section breakdown (k)"
                >
                  Sum(k)
                </button>}

                {/* Dropbox Highlights Button - hidden */}
                {false && <button
                  onClick={handleDbxClick}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-blue-700 text-white hover:bg-blue-800 font-semibold"
                  title="Dropbox highlights"
                >
                  DB
                </button>}

                {/* Hymn Recommendations Button (always visible) */}
                {isFeatureVisible('hymn') && (psalmHymnsData || lukeHymnsData) && (
                  <button
                    onClick={() => setShowHymnModal(true)}
                    className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-rose-500 text-white hover:bg-rose-600 font-semibold"
                    title="Recommended hymns"
                  >
                    Hymn
                  </button>
                )}

                {/* Bible Rhymes: rhyme chapters rendered as tracks, with lyrics and a player */}
                {isFeatureVisible('rhymeSongs') && (
                  <button
                    onClick={() => setShowRhymeSongsModal(true)}
                    className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-pink-700 text-white hover:bg-pink-800 font-semibold"
                    title="Bible Rhymes — 7 tracks with lyrics and a player"
                  >
                    &#127908; Songs
                  </button>
                )}


                {isFeatureVisible('nltPsalms') && selectedBook && <button
                  onClick={() => {
                    const bookName = selectedBook.book || selectedBook.abbrev;
                    const chapter = selectedChapter || 1;
                    const url = `https://www.biblegateway.com/passage/?search=${encodeURIComponent(bookName + ' ' + chapter)}&version=NKJV`;
                    window.open(url, '_blank');
                  }}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold inline-block bg-blue-500 text-white hover:bg-blue-600"
                  title={`Open ${selectedBook.book || selectedBook.abbrev} ${selectedChapter || 1} in BibleGateway NKJV (popup)`}
                >
                  NKJV-out
                </button>}

                {isFeatureVisible('plan') && <a
                  href="https://vercel-bible-plan.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-teal-500 text-white hover:bg-teal-600 font-semibold inline-block"
                  title="Open Bible Plan"
                >
                  Plan
                </a>}

                {isFeatureVisible('math') && <a
                  href="https://cdpn.io/pen/debug/vEKYpYB"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-teal-500 text-white hover:bg-teal-600 font-semibold inline-block"
                  title="Open Math"
                >
                  Math
                </a>}

                {isFeatureVisible('figures') && <button
                  onClick={() => setShowFiguresModal(true)}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-teal-500 text-white hover:bg-teal-600 font-semibold inline-block"
                  title="Figures"
                >
                  Figures
                </button>}

                {isFeatureVisible('copyPane2') && <button
                  onClick={() => {
                    const effectivePane2Chapter = pane2Chapter || selectedChapter;
                    const effectivePane2Abbrev = pane2Book ? pane2Book.abbrev : selectedBook?.abbrev;
                    let verses = [];
                    if (nltPsalmsData && effectivePane2Abbrev === 'ps') {
                      const nltBook = nltPsalmsData.find(b => b.abbrev === 'ps');
                      if (nltBook && nltBook.chapters[effectivePane2Chapter - 1]) {
                        verses = nltBook.chapters[effectivePane2Chapter - 1];
                      }
                    }
                    if (!verses.length && rightPaneBibleData) {
                      let bookAbbrev = effectivePane2Abbrev;
                      if (bookAbbrev && selectedTranslation.includes('he_heb')) {
                        bookAbbrev = getKjvBookAbbrev(bookAbbrev);
                      }
                      const rightPaneBook = rightPaneBibleData.find(b => b.abbrev === bookAbbrev);
                      if (rightPaneBook && rightPaneBook.chapters[effectivePane2Chapter - 1]) {
                        verses = rightPaneBook.chapters[effectivePane2Chapter - 1];
                      }
                    }
                    const bookName = pane2Book ? getBookName(pane2Book.abbrev) : (selectedBook ? (selectedBook.book || getBookName(selectedBook.abbrev)) : '');
                    const translationLabel = nltPsalmsData && effectivePane2Abbrev === 'ps' ? 'NLT' : getTranslationShortName(rightPaneTranslation);
                    const header = `${bookName} ${effectivePane2Chapter} (${translationLabel})`;
                    const text = header + '\n\n' + verses.map((v, i) => `${i + 1} ${v}`).join('\n');
                    navigator.clipboard.writeText(text);
                  }}
                  className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-purple-500 text-white hover:bg-purple-600 font-semibold inline-block"
                  title="Copy pane 2 text to clipboard"
                >
                  Copy Pane 2
                </button>}

                {/* KJV / CUV toggle */}
                {isFeatureVisible('toggleCuv') && <button
                  onClick={() => {
                    const next = rightPaneTranslation === 'zh_cuv.json' ? 'en_kjv.json' : 'zh_cuv.json';
                    setRightPaneTranslation(next);
                    setSelectedDropdownTranslation(next);
                    setSelectedTranslation('en_web.json');
                  }}
                  className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold inline-block ${
                    rightPaneTranslation === 'zh_cuv.json'
                      ? 'bg-amber-500 text-white hover:bg-amber-600'
                      : 'bg-indigo-500 text-white hover:bg-indigo-600'
                  }`}
                  title="Toggle pane 2 between KJV and CUV"
                >
                  {rightPaneTranslation === 'zh_cuv.json' ? 'to: KJV' : 'to: CUV'}
                </button>}

                {/* Toggle navigate to Psalms / Proverbs */}
                {isFeatureVisible('togglePsalms') && selectedBook && (
                  <button
                    onClick={() => {
                      handleBookSelect(selectedBook.abbrev === 'ps' ? 'prv' : 'ps');
                    }}
                    className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-pink-500 text-white hover:bg-pink-600 font-semibold"
                    title={selectedBook.abbrev === 'ps' ? 'Go to Proverbs' : 'Go to Psalms'}
                  >
                    {selectedBook.abbrev === 'ps' ? 'to: Prov' : 'to: Psalms'}
                  </button>
                )}

                {isFeatureVisible('toggleRhyme') && <button
                  onClick={() => {
                    const next = rightPaneTranslation === 'en_rhyme.json' ? 'en_web.json' : 'en_rhyme.json';
                    setRightPaneTranslation(next);
                    setSelectedDropdownTranslation(next);
                  }}
                  className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold inline-block ${
                    rightPaneTranslation === 'en_rhyme.json'
                      ? 'bg-pink-500 text-white hover:bg-pink-600'
                      : 'bg-teal-500 text-white hover:bg-teal-600'
                  }`}
                  title="Toggle pane 2 between WEB and Rhyme"
                >
                  {rightPaneTranslation === 'en_rhyme.json' ? 'to: WEB' : 'to: Rhyme'}
                </button>}

                {/* Cycle Pane 1 & 2 Translation Buttons */}
                {(() => {
                  const shortLabel = (id) => {
                    if (!id) return '?';
                    if (id.includes('kjv')) return 'kjv';
                    if (id.includes('web')) return 'web';
                    if (id.includes('cuv')) return 'cuv';
                    if (id.includes('rvr')) return 'rvr';
                    if (id.includes('he_heb')) return 'heb';
                    if (id.includes('apee')) return 'apee';
                    if (id.includes('rhyme')) return 'rhyme';
                    return id.split('_')[1] || id;
                  };
                  const cyclePane1 = () => {
                    try {
                      const currentIndex = translations.findIndex(t => t.id === selectedTranslation);
                      const nextIndex = (currentIndex + 1) % translations.length;
                      const next = translations[nextIndex].id;
                      handleApplySelectedTranslationToPane1(next);
                    } catch (e) { console.warn('Error cycling pane 1 translation:', e); }
                  };
                  const cyclePane2 = () => {
                    try {
                      const currentIndex = translations.findIndex(t => t.id === rightPaneTranslation);
                      const nextIndex = (currentIndex + 1) % translations.length;
                      const next = translations[nextIndex].id;
                      setSelectedDropdownTranslation(next);
                      setTimeout(() => {
                        try { handleApplySelectedTranslationToPane2(next); } catch (e) { console.warn('Error applying translation:', e); }
                      }, 150);
                    } catch (e) { console.warn('Error cycling pane 2 translation:', e); }
                  };
                  return (
                    <>
                      {isFeatureVisible('cyclePane1') && (
                        <div className="relative">
                          <button
                            onClick={() => setShowPane1TranslationPicker(prev => !prev)}
                            className="ml-1 px-2 py-0.5 rounded focus:outline-none text-xs bg-indigo-500 text-white hover:bg-indigo-600 font-semibold"
                            title="Pick pane 1 translation"
                          >
                            1:{shortLabel(selectedTranslation)}
                          </button>
                          {showPane1TranslationPicker && (
                            <>
                              <div className="fixed inset-0 z-40" onClick={() => setShowPane1TranslationPicker(false)} />
                              <div className={`absolute left-0 top-full mt-1 z-50 rounded shadow-lg border min-w-[200px] ${isDarkMode ? 'bg-gray-800 border-gray-600' : 'bg-white border-gray-200'}`}>
                                {translations.map((t, idx) => (
                                  <button
                                    key={t.id}
                                    onClick={() => {
                                      try { handleApplySelectedTranslationToPane1(t.id); } catch (e) { console.warn('Error applying translation:', e); }
                                      setShowPane1TranslationPicker(false);
                                    }}
                                    className={`block w-full text-left px-3 py-1.5 text-sm hover:bg-indigo-100 ${isDarkMode ? 'text-white hover:bg-gray-700' : 'text-gray-800'} ${t.id === selectedTranslation ? 'font-bold bg-indigo-50' + (isDarkMode ? ' !bg-gray-700' : '') : ''}`}
                                  >
                                    <span className="inline-block w-5 text-indigo-500 font-bold">({idx + 1})</span> {t.name}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                      {isFeatureVisible('clrPane1') && <button
                        onClick={() => setBlankPane1(prev => { const next = !prev; localStorage.setItem('blankPane1', next); return next; })}
                        className={`ml-1 px-2 py-0.5 rounded focus:outline-none text-xs font-semibold ${blankPane1 ? 'bg-red-500 text-white hover:bg-red-600' : 'bg-gray-400 text-white hover:bg-gray-500'}`}
                        title={blankPane1 ? 'Show pane 1 content' : 'Blank pane 1 for Cmd+F search'}
                      >
                        clr pane 1
                      </button>}
                    </>
                  );
                })()}

                {/* Fill-in-the-Blank Quiz Button - moved to TextToSpeech after QA */}

                {/* Study Questions Button - moved to TextToSpeech after Lower */}

                {/* Chapter Navigation Input */}
                <input
                  type="number"
                  placeholder="1"
                  className="hidden ml-2 px-1 py-0 border border-gray-300 rounded text-sm w-12"
                  min="1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const chapter = parseInt(e.target.value);
                      if (chapter && !isNaN(chapter) && chapter > 0) {
                        handleChapterSelect(chapter);
                        e.target.value = '';
                      }
                    }
                  }}
                />
                <button 
                  onClick={(e) => {
                    const chapter = parseInt(e.target.previousElementSibling.value);
                    if (chapter && !isNaN(chapter) && chapter > 0) {
                      handleChapterSelect(chapter);
                      e.target.previousElementSibling.value = '';
                    }
                  }}
                  className="hidden ml-1 px-1 py-0 bg-green-200 hover:bg-green-300 rounded text-sm font-bold"
                  title="Go to chapter"
                >
                  Go
                </button>
              </div>
            )}

            <div className="flex items-center ml-2 md:ml-2 w-full md:w-auto flex-wrap md:flex-nowrap mt-2 md:mt-0">

              {/* Book Selection Dropdown */}
              <div className="flex ml-2 items-center border-l border-gray-300 pl-2 relative">
                <button
                  onClick={() => setShowBookDropdown(!showBookDropdown)}
                  className={`hidden text-xs px-2 py-1 rounded border flex items-center ${
                    pendingBookSelection ? 'bg-yellow-100 hover:bg-yellow-200 border-yellow-300' : 'bg-gray-100 hover:bg-gray-200 border-gray-300'
                  }`}
                >
                  {pendingBookSelection ? 
                    (pendingBookSelection.book || getBookName(pendingBookSelection.abbrev)) : 
                    (selectedBook ? (selectedBook.book || getBookName(selectedBook.abbrev)) : 'Select Book')
                  }
                  <svg className="w-3 h-3 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                
                {showBookDropdown && (
                  <div className="absolute top-full left-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-50 w-64 max-h-80 overflow-y-auto">
                    {bibleData && bibleData.map((book) => (
                      <button
                        key={book.abbrev}
                        onClick={() => {
                          setPendingBookSelection(book);
                          setShowBookDropdown(false);
                        }}
                        className={`block w-full text-left px-3 py-2 text-xs hover:bg-gray-100 ${
                          selectedBook && selectedBook.abbrev === book.abbrev ? 'bg-blue-50 text-blue-700 font-medium' : ''
                        } ${
                          pendingBookSelection && pendingBookSelection.abbrev === book.abbrev ? 'bg-yellow-50 border-l-4 border-yellow-400' : ''
                        }`}
                      >
                        {book.book || getBookName(book.abbrev)}
                      </button>
                    ))}
                  </div>
                )}

                {/* Return/Apply Button */}
                {pendingBookSelection && (
                  <button
                    onClick={() => {
                      handleBookSelect(pendingBookSelection.abbrev);
                      setPendingBookSelection(null);
                    }}
                    className="ml-1 px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded text-xs flex items-center"
                    title="Navigate to selected book"
                  >
                    ⏎
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {/* Firebase Position Controls */}
          <div className="flex items-center mr-2">
            <FirebaseKeySelector
              onSelect={handleFirebasePositionSelect}
              onSave={handleFirebasePositionSave}
              currentBook={selectedBook}
              currentChapter={selectedChapter}
              currentTranslation={selectedTranslation}
              onApplyTranslationToPane1={handleApplySelectedTranslationToPane1}
              onApplyTranslationToPane2={handleApplySelectedTranslationToPane2}
              selectedDropdownTranslation={selectedDropdownTranslation}
              setSelectedDropdownTranslation={setSelectedDropdownTranslation}
              translations={translations}
              isMobileView={isMobileView}
              isTabletView={isTabletView}
              stickyPane={stickyPane}
              isDarkMode={isDarkMode}
              isSepiaMode={isSepiaMode}
              onNextChapter={handleChapterSelect}
              bibleData={bibleData}
              setSelectedBook={setSelectedBook}
              firebaseEnabled={firebaseEnabled}
              onFirebaseToggle={setFirebaseEnabled}
              showGlosses={showGlosses}
              onGlossToggle={() => setShowGlosses(!showGlosses)}
              onDarkModeToggle={toggleDarkMode}
              onTouchScrollModeChange={setTouchScrollMode}
              touchScrollMode={touchScrollMode}
              viewMode={viewMode}
              onViewModeToggle={() => setViewMode(viewMode === 'side-by-side' ? 'interleaved' : viewMode === 'interleaved' ? 'interleaved-pd' : 'side-by-side')}
              showPane2Only={showPane2Only}
              onPane2OnlyToggle={() => { const next = !showPane2Only; setShowPane2Only(next); localStorage.setItem('showPane2Only', next); }}
              dualPanePD={dualPanePD}
              onDualPanePDToggle={() => setDualPanePD(prev => !prev)}
              gridReadMode={gridReadMode}
              onGridReadModeToggle={() => setGridReadMode(prev => prev === 'delimit' ? 'undelimit' : 'delimit')}
              onShowVerseGrid={() => setShowVerseGrid(true)}
              chineseBibleData={chineseBibleData}
              lastGridVerse={lastGridVerse}
            />
          </div>

          {/* Navigation History / Breadcrumb */}
          <div className="flex items-center space-x-1 mr-2">
            <NavigationPlaceholder
              book={primaryReading.book}
              chapter={primaryReading.chapter}
              getBookName={getBookName}
              stickyPane={stickyPane}
              onStickyPaneChange={handleStickyPaneChange}
              onAudioClick={handleAudioButtonClick}
              onClipboardClick={handleClipboardButtonClick}
              onDarkModeToggle={toggleDarkMode}
              isDarkMode={isDarkMode}
              isSepiaMode={isSepiaMode}
              touchScrollMode={touchScrollMode}
              onTouchScrollModeChange={setTouchScrollMode}
              touchScrollModes={touchScrollModes}
              rightPaneBibleData={rightPaneBibleData}
              rightPaneTranslation={rightPaneTranslation}
              resetScrollTimerRef={resetScrollTimerRef}
              speechVolume={speechVolume}
              showGlosses={showGlosses}
              onGlossToggle={() => setShowGlosses(!showGlosses)}
              translations={translations}
              onTranslationChange={setRightPaneTranslation}
              verseFilterData={verseFilterData}
              showFilteredVersesOnly={showFilteredVersesOnly}
              setShowFilteredVersesOnly={(val) => {
                setShowFilteredVersesOnly(val);
                // Scroll panes to top so the filter change is immediately visible
                if (chapterContentRef.current) chapterContentRef.current.scrollTop = 0;
                if (kjvContentRef.current) kjvContentRef.current.scrollTop = 0;
              }}
              filterFileName={filterFileName}
              handleVerseFilterFile={handleVerseFilterFile}
              viewMode={viewMode}
              onViewModeToggle={() => setViewMode(viewMode === 'side-by-side' ? 'interleaved' : viewMode === 'interleaved' ? 'interleaved-pd' : 'side-by-side')}
              showPane2Only={showPane2Only}
              onPane2OnlyToggle={() => { const next = !showPane2Only; setShowPane2Only(next); localStorage.setItem('showPane2Only', next); }}
              dualPanePD={dualPanePD}
              onDualPanePDToggle={() => setDualPanePD(prev => !prev)}
              gridReadMode={gridReadMode}
              onGridReadModeToggle={() => setGridReadMode(prev => prev === 'delimit' ? 'undelimit' : 'delimit')}
              onShowVerseGrid={() => setShowVerseGrid(true)}
              chineseBibleData={chineseBibleData}
              lastGridVerse={lastGridVerse}
              pane2Book={pane2Book}
              pane2Chapter={pane2Chapter}
              showStudyQModal={showStudyQModal}
              showQuizModal={showQuizModal}
              onQuiz={() => {
                if (!fitbData) {
                  const baseUrl = getBaseUrl();
                  fetch(`${baseUrl}/en_web_fitb.json`)
                    .then(r => r.json())
                    .then(data => {
                      setFitbData(data);
                      setFitbRevealed({});
                      setShowQuizModal(true);
                    })
                    .catch(err => console.error('Failed to load FITB data:', err));
                } else {
                  setFitbRevealed({});
                  setShowQuizModal(true);
                }
              }}
              showWordsModal={showWordsModal}
              onWords={() => setShowWordsModal(true)}
              showQuiz2Modal={showQuiz2Modal}
              onQuiz2={() => { window.speechSynthesis && window.speechSynthesis.cancel(); setQuiz2BucketIndex(0); setQuiz2RevealCount(0); setShowQuiz2Modal(true); }}
              showBucketsModal={showBucketsModal}
              onBuckets={() => {
                setBucketIndex(0);
                setBucketSlider(1);
                setShowBucketsModal(true);
              }}
              showCursiveModal={showCursiveModal}
              onCursive={() => {
                setCursiveBucketIndex(0);
                const savedSource = localStorage.getItem('cursive-source') || 'pane2';
                setCursiveSource(savedSource);
                // Auto-trigger Write animation after modal renders
                setTimeout(() => {
                  const writeBtn = document.querySelector('.cursive-write-btn');
                  if (writeBtn) writeBtn.click();
                }, 600);
                if (savedSource === 'story' && storytimeData) {
                  const activeBook = pane2Book || selectedBook;
                  const activeChapter = pane2Chapter || selectedChapter;
                  if (activeBook) {
                    const bookName = abbrevToBookName[activeBook.abbrev] || activeBook.abbrev;
                    const key = `${bookName} ${activeChapter}`;
                    const story = storytimeData[key];
                    if (story) {
                      let t = story;
                      t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
                      t = t.replace(/^#{1,6}\s+/gm, '');
                      t = t.replace(/\*\*\*(.+?)\*\*\*/g, '$1');
                      t = t.replace(/\*\*(.+?)\*\*/g, '$1');
                      t = t.replace(/__(.+?)__/g, '$1');
                      t = t.replace(/\*(.+?)\*/g, '$1');
                      t = t.replace(/_(.+?)_/g, '$1');
                      t = t.replace(/`([^`]+)`/g, '$1');
                      t = t.replace(/^>\s?/gm, '');
                      t = t.replace(/^[-*]{3,}\s*$/gm, '');
                      t = t.replace(/^\|.*\|$/gm, '');
                      t = t.replace(/^[-|:\s]+$/gm, '');
                      t = t.replace(/^[-*+]\s+/gm, '');
                      t = t.replace(/^\d+\.\s+/gm, '');
                      t = t.replace(/\n{3,}/g, '\n\n');
                      const cleaned = t.trim();
                      const clean = cleaned.replace(/\s+/g, ' ').trim();
                      if (clean) {
                        let out;
                        const hasAtMarkers = /(?:^|\n)\s*@\S/.test(cleaned);
                        if (hasAtMarkers) {
                          out = cleaned.split(/\n(?=\s*@\S)/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
                        } else {
                          out = [];
                          const MAX = 500;
                          let i = 0;
                          while (i < clean.length) {
                            if (clean.length - i <= MAX) { out.push(clean.slice(i).trim()); break; }
                            let end = i + MAX;
                            const slice = clean.slice(i, end);
                            const sentEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
                            if (sentEnd > MAX / 2) { end = i + sentEnd + 1; } else {
                              const sp = clean.lastIndexOf(' ', end);
                              if (sp > i + MAX / 2) end = sp;
                            }
                            out.push(clean.slice(i, end).trim());
                            i = end;
                          }
                        }
                        setCursiveClipboardBuckets(out);
                      }
                    } else {
                      // No story available, fall back to pane2
                      setCursiveSource('pane2'); localStorage.setItem('cursive-source', 'pane2');
                      setCursiveClipboardBuckets(null);
                    }
                  }
                } else {
                  setCursiveClipboardBuckets(null);
                }
                setShowCursiveModal(true);
              }}
              showBreatheModal={showBreatheModal}
              onBreathe={() => setShowBreatheModal(true)}
              onNotes={handleNotesOpen}
              showNotesModal={showNotesModal}
              sidebarLang={sidebarLang}
              onSidebarLangCycle={() => {
                const langOptions = ['en', 'cant', 'chin', 'heb', 'span', 'fr'];
                const idx = langOptions.indexOf(sidebarLang);
                setSidebarLang(langOptions[(idx + 1) % langOptions.length]);
              }}
              onLangToggleOpen={() => {
                const isOpen = showVerseGrid || showSpanishGrid || showHebrewGrid || showFrenchGrid;
                if (isOpen) {
                  setShowVerseGrid(false);
                  setShowSpanishGrid(false);
                  setShowHebrewGrid(false);
                  setShowFrenchGrid(false);
                } else {
                  const lang = sidebarLang || 'cant';
                  setSidebarLang(lang);
                  setShowVerseGrid(lang === 'cant' || lang === 'chin');
                  setShowSpanishGrid(lang === 'span');
                  setShowHebrewGrid(lang === 'heb');
                  setShowFrenchGrid(lang === 'fr');
                }
              }}
              showVerseGrid={showVerseGrid}
              showSpanishGrid={showSpanishGrid}
              showHebrewGrid={showHebrewGrid}
              showFrenchGrid={showFrenchGrid}
              fontScale={fontScale}
              onFontScaleDown={() => setFontScale(prev => Math.max(0.5, prev - 0.1))}
              onFontScaleUp={() => setFontScale(prev => Math.min(2, prev + 0.1))}
              onClassicalMusic={() => setShowClassicalModal(true)}
              onChapterAudio={() => setShowChapterAudioModal(true)}
              verseSelectControls={renderVerseSelectNav()}
              mobilePanePill={isFeatureVisible('panePill') && isMobileView && !isTabletView && viewMode === 'side-by-side' && !showPane2Only ? (
                <span className="inline-flex rounded-full overflow-hidden border border-sky-500 text-sm font-bold" role="group" aria-label="Choose pane">
                  <button
                    onClick={() => { setShowKJVOnMobile(false); localStorage.setItem('mobilePanePreference', 'pane1'); }}
                    className={`px-3 py-1 ${!showKJVOnMobile ? 'bg-sky-500 text-white' : 'bg-white text-sky-700'}`}
                    aria-pressed={!showKJVOnMobile}
                  >
                    Pane 1
                  </button>
                  <button
                    onClick={() => { setShowKJVOnMobile(true); localStorage.setItem('mobilePanePreference', 'pane2'); }}
                    className={`px-3 py-1 ${showKJVOnMobile ? 'bg-sky-500 text-white' : 'bg-white text-sky-700'}`}
                    aria-pressed={showKJVOnMobile}
                  >
                    Pane 2
                  </button>
                </span>
              ) : null}
              onClassicalTogglePlay={() => {
                if (classicalRef.current) classicalRef.current.togglePlay();
              }}
              classicalPlaying={classicalPlaying}
              onYouTubeVideo={() => setShowYouTubeModal(true)}
              isYouTubePlaying={isYouTubePlaying}
              onYouTubeTogglePlay={() => {
                if (youtubeModalRef.current) youtubeModalRef.current.togglePlayPause();
              }}
              onDramatizedVideo={() => setShowDramatizedModal(true)}
              onDramatizedTogglePlay={() => {
                if (dramatizedModalRef.current) dramatizedModalRef.current.togglePlayPause();
              }}
              isDramatizedPlaying={isDramatizedPlaying}
              ytMode={ytMode}
              onYtModeChange={handleYtModeChange}
              showPane2Syllables={showPane2Syllables}
              onTogglePane2Syllables={() => setShowPane2Syllables(s => { const next = !s; localStorage.setItem('bible-pane2-syllables', next); return next; })}
              syllabifyText={syllabifyText}
              onRefPrompt={() => { setTextPasteContent(''); setTextParsedRefs([]); setShowRefPrompt(true); }}
              onClipboardRef={async () => {
                try {
                  const text = (await navigator.clipboard.readText()).trim();
                  const m = text.match(/^(\d+):(\d+)$/);
                  if (!m) { alert(`Clipboard "${text}" is not in ch:v format (e.g. 3:2)`); return; }
                  if (!selectedBook) { alert('No book selected'); return; }
                  const bookName = selectedBook.book || getBookName(selectedBook.abbrev);
                  navigateToRefWithHighlight(`${bookName} ${text}`);
                } catch (e) {
                  alert('Could not read clipboard. Make sure you have copied a ch:v reference.');
                }
              }}
              isFeatureVisible={isFeatureVisible}
              showScriptureWriting={showScriptureWriting}
              onScriptureWritingToggle={() => setShowScriptureWriting(v => !v)}
              onQA={() => {
                if (!studyQData) {
                  const baseUrl = getBaseUrl();
                  fetch(`${baseUrl}/study_questions.json`)
                    .then(r => r.json())
                    .then(data => { setStudyQData(data); setStudyQRevealed({}); setShowStudyQModal(true); })
                    .catch(err => console.error('Failed to load study questions:', err));
                } else {
                  setStudyQRevealed({});
                  setShowStudyQModal(prev => !prev);
                }
              }}
              onNavigate={(book, chapter) => {
                if (book && bibleData) {
                  const bookObj = bibleData.find(b => b.abbrev === book);
                  if (bookObj) {
                    setSelectedBook(bookObj);
                    setSelectedChapter(chapter);
                    setPrimaryReading({
                      book: bookObj,
                      chapter: chapter
                    });
                    setIsViewingCrossRef(false);
                    if (chapterContentRef.current) {
                      chapterContentRef.current.scrollTop = 0;
                    }
                    // Reset scroll sync initialization flag
                    lastPrimaryScrollPos.current = 0;
                                }
                }
              }}
            />
            
            {/* ← Match button: sync pane 2 to pane 1's book/chapter */}
            {selectedBook && (
              <button
                onClick={() => {
                  setPane2Book(selectedBook);
                  setPane2Chapter(selectedChapter);
                  setStrongsConcordance(null);
                  setIsViewingCrossRef(true);
                }}
                className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-md hover:bg-purple-200 transition-colors text-xs"
              >
                ← Match
              </button>
            )}

            {/* Return to Primary Reading button (only when viewing cross-reference) */}
            {isViewingCrossRef && (
              <button
                onClick={() => {
                  if (primaryReading.book) {
                    setSelectedBook(primaryReading.book);
                    setSelectedChapter(primaryReading.chapter);
                    setIsViewingCrossRef(false);
                    setPane2History([]);
                    setStrongsConcordance(null);
                    if (chapterContentRef.current) {
                      chapterContentRef.current.scrollTop = 0;
                    }
                    lastPrimaryScrollPos.current = 0;
                  }
                }}
                className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200 transition-colors text-xs"
              >
                Return
              </button>
            )}
          </div>
        </div>
        
        {/* Bible Text and KJV Split View - Responsive layout for different devices */}
        <div
          className="flex-1 flex overflow-hidden"
          onTouchStart={(e) => {
            swipeTouchStartX.current = e.touches[0].clientX;
            swipeTouchStartY.current = e.touches[0].clientY;
          }}
          onTouchEnd={(e) => {
            if (swipeTouchStartX.current === null || !isMobileView || isTabletView || viewMode !== 'side-by-side' || showPane2Only) return;
            const dx = e.changedTouches[0].clientX - swipeTouchStartX.current;
            const dy = e.changedTouches[0].clientY - swipeTouchStartY.current;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50) {
              if (dx < 0 && !showKJVOnMobile) {
                // Swipe left: go to pane 2
                setShowKJVOnMobile(true);
                localStorage.setItem('mobilePanePreference', 'pane2');
              } else if (dx < 0 && showKJVOnMobile) {
                // Swipe left while already on pane 2: go to next chapter
                const nextChapterButtons = Array.from(document.querySelectorAll('button'))
                  .filter(button => button.textContent.includes('Next Chapter'));
                if (nextChapterButtons.length > 0) {
                  nextChapterButtons[0].click();
                }
              } else if (dx > 0 && showKJVOnMobile) {
                // Swipe right: go to pane 1
                setShowKJVOnMobile(false);
                localStorage.setItem('mobilePanePreference', 'pane1');
              }
            }
            swipeTouchStartX.current = null;
            swipeTouchStartY.current = null;
          }}
        >
          {(viewMode === 'interleaved' || viewMode === 'interleaved-pd') ? (
            /* Interleaved View - Single pane with alternating verses */
            <div
              ref={chapterContentRef}
              className="w-full overflow-y-auto p-4 md:p-8 bg-white relative"
              style={{ backgroundColor: isDarkMode ? '#1f2937' : isSepiaMode ? '#f4ecd8' : '#E7DFC8', color: isDarkMode ? 'white' : isSepiaMode ? '#5a5a5a' : '#5A4333' }}
              onClick={viewMode === 'interleaved-pd' ? (e) => {
                if (e.target.tagName === 'A' || e.target.tagName === 'BUTTON' || e.target.closest('button') || e.target.closest('a') || e.target.closest('select')) return;
                const pane = chapterContentRef.current;
                if (!pane) return;
                const pageHeight = pane.clientHeight * 0.9;
                pane.scrollTop = Math.min(pane.scrollHeight - pane.clientHeight, pane.scrollTop + pageHeight);
              } : undefined}
            >
              {selectedBook && selectedChapter > 0 && (
                <div className="max-w-[85ch] mx-auto">
                  {/* Controls for interleaved view */}
                  <div className="mb-4 flex gap-2">
                    <button
                      onClick={() => {
                        handleChapterSelect(selectedChapter + 1, true);
                        if (chapterContentRef.current) {
                          setTimeout(() => {
                            chapterContentRef.current.scrollTop = 0;
                          }, 100);
                        }
                      }}
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                      title="Next Chapter"
                    >
                      Next Ch
                    </button>
                  </div>
                  <h2 className="text-3xl font-semibold flex items-center mb-5">
                    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-book-open mr-3 h-8 w-8">
                      <path d="M12 7v14"></path>
                      <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path>
                    </svg>
                    {selectedBook.book || getBookName(selectedBook.abbrev)} {selectedChapter} - Interleaved
                  </h2>
                  <div className="space-y-2">
                    {selectedBook && selectedBook.chapters && selectedBook.chapters[selectedChapter - 1] && (() => {
                      // Get verses from both translations
                      const primaryVerses = selectedBook.chapters[selectedChapter - 1];

                      // Get right pane verses — use independent pane2 state if set
                      let rightPaneVerses = [];
                      const effectivePane2Chapter = pane2Chapter || selectedChapter;
                      const effectivePane2Abbrev = pane2Book ? pane2Book.abbrev : selectedBook?.abbrev;
                      // Use NLT Psalms if active and on Psalms
                      if (nltPsalmsData && effectivePane2Abbrev === 'ps') {
                        const nltBook = nltPsalmsData.find(b => b.abbrev === 'ps');
                        if (nltBook && nltBook.chapters[effectivePane2Chapter - 1]) {
                          rightPaneVerses = nltBook.chapters[effectivePane2Chapter - 1];
                        }
                      }
                      if (!rightPaneVerses.length && rightPaneBibleData) {
                        let bookAbbrev;
                        if (pane2Book) {
                          bookAbbrev = pane2Book.abbrev;
                        } else if (selectedBook) {
                          bookAbbrev = selectedBook.abbrev;
                          if (selectedTranslation.includes('he_heb')) {
                            bookAbbrev = getKjvBookAbbrev(bookAbbrev);
                          }
                        }
                        if (bookAbbrev) {
                          const rightPaneBook = rightPaneBibleData.find(b => b.abbrev === bookAbbrev);
                          if (rightPaneBook && rightPaneBook.chapters[effectivePane2Chapter - 1]) {
                            rightPaneVerses = rightPaneBook.chapters[effectivePane2Chapter - 1];
                          }
                        }
                      }

                      // Create interleaved array
                      const maxLength = Math.max(primaryVerses.length, rightPaneVerses.length);
                      const interleavedVerses = [];

                      for (let i = 0; i < maxLength; i++) {
                        const verseNumber = i + 1;

                        // Check if should be filtered
                        let shouldShow = true;
                        if (showSelectedOnly) {
                          shouldShow = isVerseSelectedFn(selectedBook.abbrev, selectedChapter, verseNumber);
                        } else if (showFilteredVersesOnly && verseFilterData) {
                          const currentChapterFilter = verseFilterData.chapters[selectedChapter];
                          if (currentChapterFilter) {
                            shouldShow = currentChapterFilter.includes(verseNumber);
                          }
                        }

                        if (shouldShow) {
                          // Add primary translation verse
                          if (primaryVerses[i]) {
                            interleavedVerses.push({
                              type: 'primary',
                              verseNumber,
                              text: primaryVerses[i],
                              translation: getTranslationShortName(selectedTranslation)
                            });
                          }

                          // Add right pane translation verse
                          if (rightPaneVerses[i]) {
                            const pane2Label = pane2Book
                              ? `${getTranslationShortName(rightPaneTranslation)} - ${getBookName(pane2Book.abbrev)} ${effectivePane2Chapter}`
                              : getTranslationShortName(rightPaneTranslation);
                            interleavedVerses.push({
                              type: 'secondary',
                              verseNumber,
                              text: rightPaneVerses[i],
                              translation: pane2Label
                            });
                          }
                        }
                      }

                      // Render interleaved verses
                      return interleavedVerses.map((item, index) => {

                        return (
                          <div
                            key={`${item.type}-${item.verseNumber}-${index}`}
                            id={item.type === 'primary' ? `verse-${item.verseNumber}` : `right-pane-verse-${item.verseNumber}`}
                            className={`leading-relaxed p-3 rounded-md transition-colors ${
                              highlightedVerses.includes(item.verseNumber)
                                ? (isDarkMode ? 'bg-yellow-900' : 'bg-yellow-200')
                                : item.type === 'primary'
                                  ? (isDarkMode ? 'bg-gray-800' : 'bg-blue-50')
                                  : (isDarkMode ? 'bg-gray-700' : 'bg-gray-50')
                            }`}
                            style={{ fontSize: `${fontScale * 1.125}rem`, ...(highlightedVerses.includes(item.verseNumber) ? { borderLeft: '4px solid #eab308' } : {}) }}
                          >
                            <p className="flex">
                              <span
                                title={item.type === 'primary' ? 'View commentary' : 'Read verse aloud (TTS)'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (item.type === 'primary') {
                                    setVerseModalData({
                                      verseLabel: `${getBookName(selectedBook.abbrev)} ${selectedChapter}:${item.verseNumber}`,
                                      verseText: item.text,
                                      bookAbbrev: selectedBook.abbrev,
                                      chapter: selectedChapter,
                                      verseNumber: item.verseNumber,
                                    });
                                  } else {
                                    handleVerseTts(item.verseNumber, item.text, rightPaneTranslation);
                                  }
                                }}
                                className={`font-bold mr-4 cursor-pointer hover:opacity-70 ${speakingPaneVerse === item.verseNumber ? (isDarkMode ? 'text-green-400' : 'text-green-600') : (isDarkMode ? 'text-blue-400' : 'text-blue-600')}`}
                              >
                                {item.verseNumber}
                              </span>
                              <span className="flex-1">{selectedTranslation === 'he_heb_strong.json' && item.type === 'primary' ? renderWithStrongs(item.text, showGlosses) : renderWithGlosses(item.type === 'secondary' && showPane2Syllables ? syllabifyText(item.text) : item.text, showGlosses)}</span>
                              <span className={`ml-2 text-sm ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                ({item.translation})
                              </span>
                            </p>

                          </div>
                        );
                      });
                    })()}
                  </div>

                  {/* Chapter Navigation */}
                  <div className="mt-10 flex justify-between pb-4">
                    {selectedBook && selectedChapter > 1 ? (
                      <button
                        onClick={() => {
                          handleChapterSelect(selectedChapter - 1, true);
                          if (chapterContentRef.current) {
                            setTimeout(() => { chapterContentRef.current.scrollTop = 0; }, 100);
                          }
                        }}
                        className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
                      >
                        &lt; Previous Chapter
                      </button>
                    ) : <span />}

                    {renderSelectedOnlyButton()}

                    {selectedBook && selectedChapter < selectedBook.chapters.length && (
                      <button
                        onClick={() => {
                          handleChapterSelect(selectedChapter + 1, true);
                          if (chapterContentRef.current) {
                            setTimeout(() => {
                              chapterContentRef.current.scrollTop = 0;
                            }, 100);
                          }
                        }}
                        className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
                      >
                        Next Chapter (m,;e) &gt;
                      </button>
                    )}
                  </div>
                  <div className="text-center text-gray-400 text-xs pb-2">-/+ pageup/down</div>
                </div>
              )}
            </div>
          ) : (
            /* Side-by-side View - Original two-pane layout */
            <>
          {/* Bible Text Display */}
          <div
            className={`${showPane2Only ? 'hidden' : isMobileView && !isTabletView && showKJVOnMobile ? 'hidden' : isMobileView && !isTabletView ? 'w-full' : isTabletView ? 'w-1/2' : 'w-1/2'} flex flex-col relative`}
          >
            {/* Pane 1 page-down buttons — desktop/tablet only */}
            {(!isMobileView || isTabletView) && selectedBook && selectedChapter > 0 && (
              <>
                <button
                  onClick={pageDownBothPanes}
                  style={{ position: 'absolute', left: 6, top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = 'translateY(-50%)'; }}
                  title="Page down"
                >
                  <svg width="48" height="48" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
                <button
                  onClick={pageDownBothPanes}
                  style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = 'translateY(-50%)'; }}
                  title="Page down"
                >
                  <svg width="48" height="48" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
              </>
            )}
            <div
              ref={chapterContentRef}
              className={`overflow-y-auto p-4 md:p-8 ${isDarkMode ? 'bg-gray-900 text-white scrollbar-dark' : isSepiaMode ? 'scrollbar-sepia' : 'bg-white'} relative flex-1`}
              onClick={(event) => handlePaneClick(event, 'left')}
              style={isSepiaMode ? { backgroundColor: '#f4ecd8', color: '#5a5a5a', cursor: 'default', scrollbarColor: '#c4b89a #f4ecd8' } : isDarkMode ? { cursor: 'default', scrollbarColor: '#555 #1a1a2e' } : { cursor: 'default' }}
            >
            {/* Pane toggle button — mobile only, top left */}
            {isMobileView && !isTabletView && selectedBook && selectedChapter > 0 && (
              <button
                onClick={() => {
                  setShowKJVOnMobile(true);
                  localStorage.setItem('mobilePanePreference', 'pane2');
                }}
                style={{ position: 'sticky', top: 6, left: 6, zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', marginBottom: -48, float: 'left', color: 'white', fontSize: 22, fontWeight: 700 }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                title="Switch to Pane 2"
              >
                2
              </button>
            )}
            {/* Page-down buttons — mobile only, left + right */}
            {isMobileView && !isTabletView && selectedBook && selectedChapter > 0 && (
              <>
                <button
                  onClick={pageDownBothPanes}
                  style={{ position: 'sticky', top: '50%', [pageDownSide]: 6, zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', marginBottom: -48, float: pageDownSide }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                  title="Page down"
                >
                  <svg width="48" height="48" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
              </>
            )}
            {selectedBook && selectedChapter > 0 && !blankPane1 && (
              <div>
                {/* Read and Repeat buttons - Hidden */}
                <div className="hidden mb-4 flex gap-2">
                  <button
                    className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                    title="Read selected verse in English"
                    onClick={(event) => {
                      const readButtons = document.querySelectorAll('button[title="Read selected verse in English"]');
                      const targetButton = Array.from(readButtons).find(btn => btn !== event.target);
                      if (targetButton) {
                        targetButton.click();
                      }
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-play w-6 h-6">
                      <polygon points="6 3 20 12 6 21 6 3"></polygon>
                    </svg>
                  </button>
                  <button 
                    className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center" 
                    title="Repeat selected verse in English"
                    onClick={(event) => {
                      const repeatButtons = document.querySelectorAll('button[title="Repeat selected verse in English"]');
                      const targetButton = Array.from(repeatButtons).find(btn => btn !== event.target);
                      if (targetButton) {
                        targetButton.click();
                      }
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-repeat w-6 h-6">
                      <polyline points="17 1 21 5 17 9"></polyline>
                      <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
                      <polyline points="7 23 3 19 7 15"></polyline>
                      <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
                    </svg>
                  </button>
                  <button
                    className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                    title="Scroll to next verse"
                    onClick={() => {
                      const event = new CustomEvent('navigateVerse', {
                        detail: { direction: 'next' }
                      });
                      window.dispatchEvent(event);
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right w-6 h-6">
                      <polyline points="9 18 15 12 9 6"></polyline>
                    </svg>
                  </button>
                  <button
                    onClick={() => {
                      try {
                        // Find current translation index
                        const currentIndex = translations.findIndex(t => t.id === rightPaneTranslation);

                        // Calculate next index (loops back to 0 after last item)
                        const nextIndex = (currentIndex + 1) % translations.length;
                        const nextTranslation = translations[nextIndex].id;

                        // Skip Hebrew translations if they cause issues
                        let finalTranslation = nextTranslation;
                        if (nextTranslation.includes('he_heb')) {
                          const afterHebrewIndex = (nextIndex + 1) % translations.length;
                          if (translations[afterHebrewIndex] && !translations[afterHebrewIndex].id.includes('he_heb')) {
                            finalTranslation = translations[afterHebrewIndex].id;
                          }
                        }

                        // Apply translation with delay to prevent scroll errors
                        setTimeout(() => {
                          try {
                            setRightPaneTranslation(finalTranslation);
                          } catch (error) {
                            console.warn('Error applying translation:', error);
                          }
                        }, 150);
                      } catch (error) {
                        console.warn('Error cycling translation:', error);
                      }
                    }}
                    className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                    title="Cycle to next translation and apply to pane 2"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right w-3 h-3 mr-1">
                      <path d="m9 18 6-6-6-6"></path>
                    </svg>
                    n t
                  </button>
                  {selectedBook && selectedChapter < selectedBook.chapters.length && (
                    <button
                      onClick={() => {
                        handleChapterSelect(selectedChapter + 1, true);
                        // Sync KJV panel scroll with primary panel
                        if (kjvContentRef.current) {
                          setTimeout(() => {
                            kjvContentRef.current.scrollTop = 0;
                          }, 100);
                        }
                      }}
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                      title="Next Chapter"
                    >
                      Next Ch
                    </button>
                  )}

                </div>
                <h2 className="text-3xl font-semibold flex items-center mb-5">
                  <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-book-open mr-3 h-8 w-8">
                    <path d="M12 7v14"></path>
                    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path>
                  </svg>
                  
                  {isMobileView && !isTabletView && !showKJVOnMobile && (
                    <button 
                      onClick={() => {
                        setShowKJVOnMobile(true);
                        // Save preference
                        localStorage.setItem('mobilePanePreference', 'pane2');
                      }}
                      className="ml-3 px-3 py-1 text-sm bg-blue-500 text-white rounded-md shadow-sm"
                    >
                      Show Pane 2
                    </button>
                  )}
                  {selectedBook.book || getBookName(selectedBook.abbrev)} {selectedChapter}
                  {selectedTranslation !== 'en_kjv.json' && (
                    <span className="ml-2 text-gray-500">
                      ({getTranslationShortName(selectedTranslation)})
                    </span>
                  )}
                  <a href="https://cdpn.io/pen/debug/OPJBXKj" target="_blank" rel="noopener noreferrer" className="ml-3 text-blue-500 hover:text-blue-700">
                    <Link className="h-6 w-6" />
                  </a>
                  <span className="ml-3 px-2 py-1 rounded text-xs bg-blue-50 text-blue-800">
                    Exact Sync
                  </span>
                </h2>
                <div className="space-y-5">
                  {showSelectedOnly && selectedBook && !(selectedVerses[`${selectedBook.abbrev}-${selectedChapter}`] || []).length && (
                    <p className="text-gray-500 italic">No verses selected in this chapter. Open the ☑ button in the navbar and turn off “Selected verses only” to pick some.</p>
                  )}
                  {selectedBook && selectedBook.chapters && selectedBook.chapters[selectedChapter - 1] &&
                    selectedBook.chapters[selectedChapter - 1]
                      .map((verse, originalIndex) => ({ verse, verseNumber: originalIndex + 1 }))
                      .filter(({ verseNumber }) => {
                        // Selected-only toggle: show just the checked verses
                        if (showSelectedOnly) return isVerseSelectedFn(selectedBook.abbrev, selectedChapter, verseNumber);

                        // If filtering is disabled, show all verses
                        if (!showFilteredVersesOnly || !verseFilterData) return true;

                        // Check if we have filter data for current chapter
                        const currentChapterFilter = verseFilterData.chapters[selectedChapter];

                        // If no filter data for this chapter, show all verses
                        if (!currentChapterFilter) return true;

                        // Only show verses that are in the filter list
                        return currentChapterFilter.includes(verseNumber);
                      })
                      .map(({ verse, verseNumber }, displayIndex) => {
                    const isVerseSelected = isVerseSelectedFn(selectedBook.abbrev, selectedChapter, verseNumber);

                    return (
                      <div
                        key={verseNumber}
                        id={`verse-${verseNumber}`}
                        className={`leading-relaxed p-4 rounded-md transition-colors ${
                          isVerseSelected ? (isDarkMode ? 'bg-gray-800' : 'bg-blue-50') : ''
                        } ${kbVerse === verseNumber ? 'ring-2 ring-sky-500' : ''}`}
                        style={{ fontSize: `${fontScale * 1.125}rem` }}
                      >
                        <p className="flex">
                          <span
                            title="View commentary"
                            onClick={(e) => {
                              e.stopPropagation();
                              setVerseModalData({
                                verseLabel: `${getBookName(selectedBook.abbrev)} ${selectedChapter}:${verseNumber}`,
                                verseText: verse,
                                bookAbbrev: selectedBook.abbrev,
                                chapter: selectedChapter,
                                verseNumber,
                              });
                            }}
                            className={`font-bold mr-4 cursor-pointer hover:opacity-70 ${speakingPaneVerse === verseNumber ? (isDarkMode ? 'text-green-400' : 'text-green-600') : (isDarkMode ? 'text-blue-400' : 'text-blue-600')}`}
                          >{verseNumber}</span>
                          <span className="flex-1">{selectedTranslation === 'he_heb_strong.json' ? renderWithStrongs(verse, showGlosses) : renderWithGlosses(verse, showGlosses)}</span>
                          <input
                            type="checkbox"
                            data-verse-cb={verseNumber}
                            data-verse-book={selectedBook.abbrev}
                            data-verse-chapter={selectedChapter}
                            checked={isVerseSelected}
                            disabled={!dropboxAccessToken}
                            onChange={() => toggleVerseSelected(selectedBook.abbrev, selectedChapter, verseNumber)}
                            title={!dropboxAccessToken ? 'Sign in to Dropbox to select verses' : isVerseSelected ? 'Unselect verse' : 'Select verse'}
                            aria-label={`Select verse ${verseNumber}`}
                            className={`ml-3 mt-2 h-5 w-5 flex-shrink-0 ${dropboxAccessToken ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'}`}
                          />
                        </p>

                      </div>
                    );
                      })
                  }
                </div>

                {/* Chapter Navigation - Simple inline approach */}
                <div className="mt-10 flex justify-between pb-4">
                  {selectedBook && selectedChapter > 1 ? (
                      <button
                        onClick={() => {
                          handleChapterSelect(selectedChapter - 1, true);
                          if (kjvContentRef.current) {
                            setTimeout(() => { kjvContentRef.current.scrollTop = 0; }, 100);
                          }
                        }}
                        className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
                      >
                        &lt; Previous Chapter
                      </button>
                    ) : <span />}

                  {/* Home button to scroll to top */}
                  {renderSelectedOnlyButton()}

                  {selectedBook && selectedChapter < selectedBook.chapters.length && (
                    <button
                      onClick={() => {
                        handleChapterSelect(selectedChapter + 1, true);
                        // Sync KJV panel scroll with primary panel
                        if (kjvContentRef.current) {
                          setTimeout(() => {
                            kjvContentRef.current.scrollTop = 0;
                          }, 100);
                        }
                      }}
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
                    >
                      Next Chapter (m,;e) &gt;
                    </button>
                  )}

                  {/* Next Book button - appears when at last chapter but not at last book */}
                  {selectedBook && selectedChapter === selectedBook.chapters?.length && bibleData && (() => {
                    const currentBookIndex = bibleData.findIndex(b => b.abbrev === selectedBook.abbrev);
                    return currentBookIndex !== -1 && currentBookIndex < bibleData.length - 1;
                  })() && (
                    <button
                      onClick={() => {
                        console.log("=== NEXT BOOK BUTTON CLICKED ===");
                        const currentBookIndex = bibleData.findIndex(b => b.abbrev === selectedBook.abbrev);
                        console.log("Button - Current book index:", currentBookIndex);
                        console.log("Button - Total books:", bibleData.length);
                        
                        if (currentBookIndex !== -1 && currentBookIndex < bibleData.length - 1) {
                          const nextBook = bibleData[currentBookIndex + 1];
                          console.log("Button - Next Book found:", { 
                            currentBookIndex,
                            nextBookIndex: currentBookIndex + 1,
                            currentBook: selectedBook.abbrev, 
                            nextBook: nextBook.abbrev,
                            nextBookChapters: nextBook.chapters?.length 
                          });
                          
                          // Ensure the next book has valid chapter data
                          if (nextBook && nextBook.chapters && nextBook.chapters.length > 0) {
                            console.log("Button - Navigating to next book...");
                            setSelectedBook(nextBook);
                            setTimeout(() => {
                              console.log("Button - Calling handleChapterSelect(1, true)");
                              handleChapterSelect(1, true);
                            }, 100);
                          } else {
                            console.error("Button - Next book has invalid chapter data:", nextBook);
                          }
                        }
                      }}
                      className="bg-white bg-opacity-80 border border-orange-300 hover:bg-orange-100 text-orange-700 font-bold rounded px-8 py-4 shadow text-xl"
                    >
                      Next Book (1,2,3) &gt;
                    </button>
                  )}
                  
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Right Pane Bible Panel - Toggle visibility on mobile, always show on tablet and desktop */}
          {(showPane2Only || !isMobileView || isTabletView || showKJVOnMobile) && (
            <div className={`${showPane2Only ? 'w-full' : isMobileView && !isTabletView ? 'w-full' : 'w-1/2'} ${showPane2Only ? '' : 'border-l'} ${isDarkMode ? 'border-gray-700 bg-gray-800' : isSepiaMode ? 'border-gray-300' : 'border-gray-200 bg-gray-50'} flex flex-col relative`} style={isSepiaMode ? { backgroundColor: '#f4ecd8' } : {}}>
              {/* Pane 2 chapter nav arrows — desktop/tablet only */}
              {(!isMobileView || isTabletView) && selectedBook && (() => {
                const p2Book = pane2Book || selectedBook;
                const p2Chapter = pane2Chapter || selectedChapter;
                const hasPrev = p2Chapter > 1;
                const hasNext = p2Book && p2Chapter < p2Book.chapters.length;
                const navToChapter = (ch) => {
                  localStorage.removeItem('mobileScrollPosition');
                  setMobileScrollPosition(0);
                  setSelectedBook(p2Book);
                  setSelectedChapter(ch);
                  setPane2Book(null);
                  setPane2Chapter(null);
                  setPrimaryReading({ book: p2Book, chapter: ch });
                  setIsViewingCrossRef(false);
                  setTimeout(() => { handleHomeReset(); }, 100);
                };
                return (
                  <>
                    <button
                      onClick={pageDownBothPanes}
                      style={{ position: 'absolute', left: 6, top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = 'translateY(-50%)'; }}
                      title="Page down"
                    >
                      <svg width="48" height="48" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                    <button
                      onClick={pageDownBothPanes}
                      style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = 'translateY(-50%)'; }}
                      title="Page down"
                    >
                      <svg width="48" height="48" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                    <button
                      onClick={() => {
                        const pane = kjvContentRef.current;
                        if (!pane) return;
                        const paneRect = pane.getBoundingClientRect();
                        let topVerse = 1;
                        for (let i = 1; i <= 200; i++) {
                          const el = document.getElementById(`right-pane-verse-${i}`);
                          if (!el) break;
                          const elRect = el.getBoundingClientRect();
                          if (elRect.bottom > paneRect.top + 40) {
                            topVerse = i;
                            break;
                          }
                        }
                        // Check if bottom buttons are visible — if so, copy all remaining verses
                        const bottomBtns = document.getElementById('pane2-bottom-buttons');
                        const atBottom = bottomBtns && bottomBtns.getBoundingClientRect().top < paneRect.bottom;
                        let lastVerse = topVerse;
                        if (atBottom) {
                          for (let i = topVerse + 1; i <= 200; i++) {
                            if (!document.getElementById(`right-pane-verse-${i}`)) break;
                            lastVerse = i;
                          }
                        }
                        const texts = [];
                        for (let v = topVerse; v <= lastVerse; v++) {
                          const verseEl = document.getElementById(`right-pane-verse-${v}`);
                          if (verseEl) {
                            const p = verseEl.querySelector('p');
                            if (p) {
                              const spans = p.querySelectorAll('span');
                              const textSpan = spans.length >= 2 ? spans[1] : null;
                              const text = textSpan ? textSpan.textContent.trim() : p.textContent.trim();
                              if (text) texts.push(text);
                            }
                          }
                        }
                        if (texts.length) {
                          setLastCopiedVerseRange({ topVerse, lastVerse });
                          navigator.clipboard.writeText(texts.join('\n')).then(() => {
                            const btn = document.getElementById('pane2-copy-btn');
                            if (btn) { const orig = btn.innerHTML; btn.innerHTML = '<span style="font-size:22px;color:rgba(0,0,0,0.7)">✓</span>'; setTimeout(() => { btn.innerHTML = orig; }, 1000); }
                            // Scroll to next verse after copying
                            const nextVerseEl = document.getElementById(`right-pane-verse-${lastVerse + 1}`);
                            if (nextVerseEl && pane) {
                              const freshPaneRect = pane.getBoundingClientRect();
                              const nextRect = nextVerseEl.getBoundingClientRect();
                              const offset = nextRect.top - freshPaneRect.top + pane.scrollTop;
                              pane.scrollTo({ top: offset, behavior: 'smooth' });
                            }
                          });
                        }
                      }}
                      id="pane2-copy-btn"
                      style={{ position: 'absolute', bottom: 6, left: '50%', transform: 'translateX(-50%)', zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'translateX(-50%) scale(1.1)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = 'translateX(-50%)'; }}
                      title="Copy verse from pane 2"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    </button>
                  </>
                );
              })()}
              {/* Pane 2 copy button moved inside scrollable div */}
              {/* KJV Bible Text Display */}
              <div
                ref={kjvContentRef}
                className={`flex-1 p-8 overflow-y-auto ${isDarkMode ? 'bg-gray-900 text-white scrollbar-dark' : isSepiaMode ? 'scrollbar-sepia' : 'bg-white'}`}
                onClick={async (event) => {
                  if (event.target.tagName === 'A' || event.target.tagName === 'BUTTON' || event.target.closest('button') || event.target.closest('a') || event.target.closest('select')) return;
                  try {
                    const text = (await navigator.clipboard.readText()).trim();
                    const m = text.match(/^(\d+):(\d+)$/);
                    if (!m) return; // silently ignore non-ch:v clipboard content
                    if (text === lastPaneClickClipboardRef.current) return; // same ref as last click, already navigated
                    if (!selectedBook) return;
                    lastPaneClickClipboardRef.current = text;
                    const bookName = selectedBook.book || getBookName(selectedBook.abbrev);
                    navigateToRefWithHighlight(`${bookName} ${text}`);
                  } catch (e) {
                    // silently ignore clipboard read failures
                  }
                }}
                style={isSepiaMode ? { backgroundColor: '#f4ecd8', color: '#5a5a5a', cursor: 'default', scrollbarColor: '#c4b89a #f4ecd8' } : isDarkMode ? { cursor: 'default', scrollbarColor: '#555 #1a1a2e' } : { cursor: 'default' }}
              >
                {/* Pane toggle button — mobile only, top left */}
                {isMobileView && !isTabletView && (
                  <button
                    onClick={() => {
                      setShowKJVOnMobile(false);
                      localStorage.setItem('mobilePanePreference', 'pane1');
                    }}
                    style={{ position: 'sticky', top: 6, left: 6, zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', marginBottom: -48, float: 'left', color: 'white', fontSize: 22, fontWeight: 700 }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                    title="Switch to Pane 1"
                  >
                    1
                  </button>
                )}
                {/* TTS button — mobile only, top right */}
                {isMobileView && !isTabletView && selectedBook && (
                  <button
                    onClick={() => {
                      const pane = kjvContentRef.current;
                      if (!pane) return;
                      const paneRect = pane.getBoundingClientRect();
                      let topVerse = 1;
                      for (let i = 1; i <= 200; i++) {
                        const el = document.getElementById(`right-pane-verse-${i}`);
                        if (!el) break;
                        const elRect = el.getBoundingClientRect();
                        if (elRect.bottom > paneRect.top + 40) {
                          topVerse = i;
                          break;
                        }
                      }
                      const bottomBtns = document.getElementById('pane2-bottom-buttons');
                      const atBottom = bottomBtns && bottomBtns.getBoundingClientRect().top < paneRect.bottom;
                      let lastVerse = topVerse;
                      if (atBottom) {
                        for (let i = topVerse + 1; i <= 200; i++) {
                          if (!document.getElementById(`right-pane-verse-${i}`)) break;
                          lastVerse = i;
                        }
                      }
                      window.dispatchEvent(new CustomEvent('speakVerseContent', {
                        detail: { verseNumber: topVerse, lastVerse: lastVerse, lang: sidebarLang || 'en' }
                      }));
                    }}
                    style={{ position: 'sticky', top: 6, right: 6, zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', marginBottom: -48, float: 'right' }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                    title="Read verse aloud (TTS)"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
                  </button>
                )}
                {/* Copy button — mobile only, top center */}
                {isMobileView && !isTabletView && selectedBook && (
                  <button
                    onClick={() => {
                      const pane = kjvContentRef.current;
                      if (!pane) return;
                      const paneRect = pane.getBoundingClientRect();
                      let topVerse = 1;
                      for (let i = 1; i <= 200; i++) {
                        const el = document.getElementById(`right-pane-verse-${i}`);
                        if (!el) break;
                        const elRect = el.getBoundingClientRect();
                        if (elRect.bottom > paneRect.top + 40) {
                          topVerse = i;
                          break;
                        }
                      }
                      const bottomBtns = document.getElementById('pane2-bottom-buttons');
                      const atBottom = bottomBtns && bottomBtns.getBoundingClientRect().top < paneRect.bottom;
                      let lastVerse = topVerse;
                      if (atBottom) {
                        for (let i = topVerse + 1; i <= 200; i++) {
                          if (!document.getElementById(`right-pane-verse-${i}`)) break;
                          lastVerse = i;
                        }
                      }
                      const texts = [];
                      for (let v = topVerse; v <= lastVerse; v++) {
                        const verseEl = document.getElementById(`right-pane-verse-${v}`);
                        if (verseEl) {
                          const p = verseEl.querySelector('p');
                          if (p) {
                            const spans = p.querySelectorAll('span');
                            const textSpan = spans.length >= 2 ? spans[1] : null;
                            const text = textSpan ? textSpan.textContent.trim() : p.textContent.trim();
                            if (text) texts.push(text);
                          }
                        }
                      }
                      if (texts.length) {
                        setLastCopiedVerseRange({ topVerse, lastVerse });
                        navigator.clipboard.writeText(texts.join('\n')).then(() => {
                          const btn = document.getElementById('pane2-copy-btn-mobile');
                          if (btn) { const orig = btn.innerHTML; btn.innerHTML = '<span style="font-size:22px;color:rgba(0,0,0,0.7)">✓</span>'; setTimeout(() => { btn.innerHTML = orig; }, 1000); }
                          // Scroll to next verse after copying
                          const nextVerseEl = document.getElementById(`right-pane-verse-${lastVerse + 1}`);
                          if (nextVerseEl && pane) {
                            const freshPaneRect = pane.getBoundingClientRect();
                            const nextRect = nextVerseEl.getBoundingClientRect();
                            const offset = nextRect.top - freshPaneRect.top + pane.scrollTop;
                            pane.scrollTo({ top: offset, behavior: 'smooth' });
                          }
                        });
                      }
                    }}
                    id="pane2-copy-btn-mobile"
                    style={{ position: 'sticky', top: 6, left: '50%', transform: 'translateX(-50%)', zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', marginBottom: -48 }}
                    title="Copy verse from pane 2"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  </button>
                )}
                {/* Page-down buttons — mobile only, left + right */}
                {isMobileView && !isTabletView && (
                  <>
                    <button
                      onClick={pageDownBothPanes}
                      style={{ position: 'sticky', top: '50%', [pageDownSide]: 6, zIndex: 10, width: 48, height: 48, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', marginBottom: -48, float: pageDownSide }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                      title="Page down"
                    >
                      <svg width="48" height="48" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                  </>
                )}
                {showStudyQModal && studyQData && (() => {
                  const bookName = selectedBook ? (selectedBook.book || getBookName(selectedBook.abbrev)) : '';
                  const bookQuestions = selectedBook && studyQData[selectedBook.abbrev];
                  const chapterQuestions = bookQuestions && bookQuestions[String(selectedChapter)];
                  // Build table of contents from all available books/chapters
                  const toc = Object.entries(studyQData).map(([abbrev, chapters]) => ({
                    abbrev,
                    chapters: Object.keys(chapters).map(Number).sort((a, b) => a - b)
                  }));
                  return (
                    <div className={`${showPane2Only ? 'max-w-[70ch] mx-auto' : ''} pb-8`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <h3 style={{ margin: 0, fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333' }}>
                          {chapterQuestions ? `${bookName} ${selectedChapter} — Study Questions` : 'Study Questions'}
                        </h3>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => setStudyQFontSize(prev => Math.max(10, prev - 2))} style={{ width: 28, height: 28, fontSize: 16, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}>−</button>
                          <button onClick={() => setStudyQFontSize(prev => Math.min(28, prev + 2))} style={{ width: 28, height: 28, fontSize: 16, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}>+</button>
                          <button onClick={() => setShowStudyQModal(false)} style={{ width: 28, height: 28, fontSize: 14, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', background: isDarkMode ? '#555' : '#d0d0d0', color: isDarkMode ? '#e0e0e0' : '#333' }}>✕</button>
                        </div>
                      </div>
                      {/* Table of contents */}
                      <div style={{ marginBottom: 16, fontSize: studyQFontSize - 2, color: isDarkMode ? '#aaa' : '#666' }}>
                        <strong style={{ color: isDarkMode ? '#f59e0b' : '#b45309' }}>Available: </strong>
                        {toc.map(({ abbrev, chapters }) => (
                          <span key={abbrev} style={{ marginRight: 8 }}>{abbrev.toUpperCase()} ch {chapters.join(', ')}</span>
                        ))}
                      </div>
                      {chapterQuestions ? (
                        chapterQuestions.map((section, si) => (
                          <div key={si} style={{ marginBottom: si < chapterQuestions.length - 1 ? 16 : 0 }}>
                            {chapterQuestions.length > 1 && (
                              <div style={{ fontSize: studyQFontSize - 2, fontWeight: 600, color: isDarkMode ? '#f59e0b' : '#b45309', marginBottom: 8, paddingBottom: 4, borderBottom: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}` }}>
                                {section.passage}
                              </div>
                            )}
                            {section.questions.map((q, qi) => {
                              const globalIdx = `${si}-${qi}`;
                              return (
                                <div key={qi} onClick={() => setStudyQRevealed(prev => ({ ...prev, [globalIdx]: !prev[globalIdx] }))}
                                  style={{ margin: '0 0 6px', fontSize: studyQFontSize, lineHeight: 1.6, padding: '6px 10px', borderRadius: 8, cursor: 'pointer', background: studyQRevealed[globalIdx] ? (isDarkMode ? '#3a2e1a' : '#fef3c7') : 'transparent', transition: 'background 0.15s', display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                  <span style={{ fontWeight: 700, color: isDarkMode ? '#f59e0b' : '#b45309', fontSize: studyQFontSize - 2, minWidth: 20, flexShrink: 0 }}>{qi + 1}</span>
                                  <span style={{ color: isDarkMode ? '#d0d0d0' : '#333' }}>{q}</span>
                                </div>
                              );
                            })}
                          </div>
                        ))
                      ) : (
                        <p style={{ color: isDarkMode ? '#aaa' : '#666', textAlign: 'center', fontSize: studyQFontSize }}>
                          No study questions for {bookName} {selectedChapter}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {!showStudyQModal && selectedBook && selectedChapter > 0 && (
                <div className={showPane2Only ? 'max-w-[70ch] mx-auto' : ''}>
                  {/* Read and Repeat buttons - Hidden */}
                  <div className="hidden mb-4 flex gap-2">
                    <button
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                      title="Read selected verse in English"
                      onClick={(event) => {
                        const readButtons = document.querySelectorAll('button[title="Read selected verse in English"]');
                        const targetButton = Array.from(readButtons).find(btn => btn !== event.target);
                        if (targetButton) {
                          targetButton.click();
                        }
                      }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-play w-6 h-6">
                        <polygon points="6 3 20 12 6 21 6 3"></polygon>
                      </svg>
                    </button>
                    <button 
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center" 
                      title="Repeat selected verse in English"
                      onClick={(event) => {
                        const repeatButtons = document.querySelectorAll('button[title="Repeat selected verse in English"]');
                        const targetButton = Array.from(repeatButtons).find(btn => btn !== event.target);
                        if (targetButton) {
                          targetButton.click();
                        }
                      }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-repeat w-6 h-6">
                        <polyline points="17 1 21 5 17 9"></polyline>
                        <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
                        <polyline points="7 23 3 19 7 15"></polyline>
                        <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
                      </svg>
                    </button>
                    <button
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                      title="Scroll to next verse"
                      onClick={() => {
                        const event = new CustomEvent('navigateVerse', {
                          detail: { direction: 'next' }
                        });
                        window.dispatchEvent(event);
                      }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right w-6 h-6">
                        <path d="m9 18 6-6-6-6"></path>
                      </svg>
                    </button>
                    <button
                      onClick={() => {
                        try {
                          // Find current translation index
                          const currentIndex = translations.findIndex(t => t.id === rightPaneTranslation);

                          // Calculate next index (loops back to 0 after last item)
                          const nextIndex = (currentIndex + 1) % translations.length;
                          const nextTranslation = translations[nextIndex].id;

                          // Skip Hebrew translations if they cause issues
                          let finalTranslation = nextTranslation;
                          if (nextTranslation.includes('he_heb')) {
                            const afterHebrewIndex = (nextIndex + 1) % translations.length;
                            if (translations[afterHebrewIndex] && !translations[afterHebrewIndex].id.includes('he_heb')) {
                              finalTranslation = translations[afterHebrewIndex].id;
                            }
                          }

                          // Apply translation with delay to prevent scroll errors
                          setTimeout(() => {
                            try {
                              setRightPaneTranslation(finalTranslation);
                            } catch (error) {
                              console.warn('Error applying translation:', error);
                            }
                          }, 150);
                        } catch (error) {
                          console.warn('Error cycling translation:', error);
                        }
                      }}
                      className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                      title="Cycle to next translation and apply to pane 2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right w-3 h-3 mr-1">
                        <path d="m9 18 6-6-6-6"></path>
                      </svg>
                      n t
                    </button>
                    {selectedBook && selectedChapter < selectedBook.chapters.length && (
                      <button
                        onClick={() => {
                          // Clear mobile scroll position immediately to prevent restoration
                          localStorage.removeItem('mobileScrollPosition');
                          setMobileScrollPosition(0);
                          
                          handleChapterSelect(selectedChapter + 1, true);
                          
                          // Reset all scroll state after content loads
                          setTimeout(() => {
                            handleHomeReset();
                          }, 100);
                        }}
                        className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl flex items-center"
                        title="Next Chapter"
                      >
                        Next Ch
                      </button>
                    )}
                  </div>
                  <h2 className="text-3xl mr-2 font-semibold mb-5 flex items-center">
                    {isMobileView && !isTabletView && (
                      <button 
                        onClick={() => {
                          setShowKJVOnMobile(false);
                          // Save preference
                          localStorage.setItem('mobilePanePreference', 'pane1');
                        }}
                        className="mr-3 px-3 py-1 text-sm bg-blue-500 text-white rounded-md shadow-sm"
                      >
                        Show Pane 1
                      </button>
                    )}
                    {pane2Book ? getBookName(pane2Book.abbrev) : (selectedBook.book || getBookName(selectedBook.abbrev))} {pane2Chapter || selectedChapter} <span className="text-gray-500 ml-2">({nltPsalmsData && (pane2Book ? pane2Book.abbrev : selectedBook?.abbrev) === 'ps' ? 'NLT' : getTranslationShortName(rightPaneTranslation)})</span>
                    <span className="ml-3 px-2 py-1 rounded text-xs bg-blue-50 text-blue-800">
                      Exact Sync
                    </span>
                    <div className="ml-auto flex items-center">
                    </div>
                  </h2>
                  <div className="space-y-5">
                    {/* Strong's Concordance View */}
                    {strongsConcordance && (
                      <div className="p-4">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className={`text-lg font-bold ${isDarkMode ? 'text-purple-300' : 'text-purple-700'}`}>
                            {strongsConcordance.number}
                            {strongsConcordance.def && (
                              <span className={`ml-2 font-normal ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                                {strongsConcordance.def.word}
                                {strongsConcordance.def.translit && (
                                  <span className="italic ml-1 text-sm">({strongsConcordance.def.translit})</span>
                                )}
                              </span>
                            )}
                          </h3>
                          <button
                            onClick={() => setStrongsConcordance(null)}
                            className={`px-3 py-1 rounded text-sm font-semibold ${isDarkMode ? 'bg-gray-700 text-gray-300 hover:bg-gray-600' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`}
                          >
                            Close
                          </button>
                        </div>
                        {strongsConcordance.def && (strongsConcordance.def.strongs_def || strongsConcordance.def.kjv_def) && (
                          <div className={`mb-3 p-2 rounded text-sm ${isDarkMode ? 'bg-gray-800 text-gray-300' : 'bg-purple-50 text-gray-700'}`}>
                            {strongsConcordance.def.strongs_def && (
                              <div className="mb-1">{strongsConcordance.def.strongs_def}</div>
                            )}
                            {strongsConcordance.def.kjv_def && (
                              <div className={`text-xs ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                <span className="font-semibold">KJV: </span>{strongsConcordance.def.kjv_def}
                              </div>
                            )}
                          </div>
                        )}
                        <div className={`mb-2 text-xs ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                          {strongsConcordance.refs.length} occurrences
                        </div>
                        <div className="space-y-1" style={{ fontSize: `${fontScale * 0.95}rem` }}>
                          {strongsConcordance.refs.map((ref, i) => (
                            <button
                              key={i}
                              onClick={() => {
                                const book = (rightPaneBibleData || bibleData || []).find(b => b.abbrev === ref.b);
                                if (book) {
                                  // Save current state (including concordance) so Back can restore it
                                  setPane2History(h => [...h, { book: pane2Book, chapter: pane2Chapter, concordance: strongsConcordance }]);
                                  setPane2Book(book);
                                  setPane2Chapter(ref.c);
                                  setStrongsConcordance(null);
                                  setIsViewingCrossRef(true);
                                  setTimeout(() => {
                                    const el = document.getElementById(`right-pane-verse-${ref.v}`);
                                    const pane = kjvContentRef.current;
                                    if (el && pane) {
                                      isManuallyScrolling.current = true;
                                      const elRect = el.getBoundingClientRect();
                                      const paneRect = pane.getBoundingClientRect();
                                      const offset = elRect.top - paneRect.top + pane.scrollTop - pane.clientHeight / 3;
                                      pane.scrollTo({ top: offset, behavior: 'smooth' });
                                      el.style.backgroundColor = isDarkMode ? '#78350f' : '#fef9c3';
                                      el.style.color = isDarkMode ? '#fde68a' : '';
                                      setTimeout(() => { el.style.backgroundColor = ''; el.style.color = ''; }, 3000);
                                      setTimeout(() => { isManuallyScrolling.current = false; }, 800);
                                    }
                                  }, 300);
                                }
                              }}
                              className={`block w-full text-left px-3 py-1.5 rounded transition-colors ${
                                isDarkMode
                                  ? 'text-blue-300 hover:bg-gray-800'
                                  : 'text-blue-600 hover:bg-blue-50'
                              }`}
                            >
                              {getBookName(ref.b)} {ref.c}:{ref.v}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Modified to handle right pane translation */}
                    {!strongsConcordance && (rightPaneBibleData || nltPsalmsData) && selectedBook && (
                      (() => {
                        // Use pane2Book/pane2Chapter if set (cross-ref navigation), else follow pane 1
                        let bookAbbrev = pane2Book ? pane2Book.abbrev : selectedBook.abbrev;
                        if (!pane2Book && selectedTranslation.includes('he_heb')) {
                          bookAbbrev = getKjvBookAbbrev(bookAbbrev);
                        }
                        const effectiveChapter = pane2Chapter || selectedChapter;

                        // Use NLT Psalms if active and on Psalms
                        let resolvedVerses = null;
                        if (nltPsalmsData && bookAbbrev === 'ps') {
                          const nltBook = nltPsalmsData.find(b => b.abbrev === 'ps');
                          if (nltBook && nltBook.chapters[effectiveChapter - 1]) {
                            resolvedVerses = nltBook.chapters[effectiveChapter - 1];
                          }
                        }
                        if (!resolvedVerses) {
                          const rightPaneBook = rightPaneBibleData && rightPaneBibleData.find(b => b.abbrev === bookAbbrev);
                          if (rightPaneBook && rightPaneBook.chapters[effectiveChapter - 1]) {
                            resolvedVerses = rightPaneBook.chapters[effectiveChapter - 1];
                          }
                        }
                        if (resolvedVerses) {
                          return resolvedVerses
                            .map((verse, originalIndex) => ({ verse, verseNumber: originalIndex + 1 }))
                            .filter(({ verseNumber }) => {
                              // Selected-only toggle: same checked verses as pane 1 (keyed by the book/chapter pane 2 is showing)
                              if (showSelectedOnly) return isVerseSelectedFn(pane2Book ? pane2Book.abbrev : selectedBook.abbrev, effectiveChapter, verseNumber);

                              // If filtering is disabled, show all verses
                              if (!showFilteredVersesOnly || !verseFilterData) return true;

                              // Check if we have filter data for current chapter
                              const currentChapterFilter = verseFilterData.chapters[effectiveChapter];

                              // If no filter data for this chapter, show all verses
                              if (!currentChapterFilter) return true;

                              // Only show verses that are in the filter list
                              return currentChapterFilter.includes(verseNumber);
                            })
                            .map(({ verse, verseNumber }) => {
                            // Pane 1 is hidden (phone showing pane 2, or P2 Only): offer the verse checkboxes here instead
                            const pane1Hidden = showPane2Only || (isMobileView && !isTabletView && showKJVOnMobile);
                            const selAbbrev = pane2Book ? pane2Book.abbrev : selectedBook.abbrev;
                            const p2Selected = pane1Hidden && isVerseSelectedFn(selAbbrev, effectiveChapter, verseNumber);
                            return (
                              <div
                                key={verseNumber}
                                id={`right-pane-verse-${verseNumber}`}
                                className={`leading-relaxed p-4 rounded-md transition-colors ${p2Selected ? (isDarkMode ? 'bg-gray-800' : 'bg-blue-50') : ''} ${pane1Hidden && kbVerse === verseNumber ? 'ring-2 ring-sky-500' : ''}`}
                                style={{ fontSize: `${fontScale * 1.125}rem` }}
                              >
                                <p className="flex">
                                  <span
                                    title="View commentary"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const verseStr = typeof verse === 'string' ? verse : (verse?.text || verse?.verse || String(verse));
                                      const bookName = getBookName(bookAbbrev);
                                      setVerseModalData({
                                        verseLabel: `${bookName} ${effectiveChapter}:${verseNumber}`,
                                        verseText: verseStr,
                                        bookAbbrev,
                                        chapter: effectiveChapter,
                                        verseNumber,
                                      });
                                    }}
                                    className={`font-bold mr-4 cursor-pointer hover:opacity-70 ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}
                                  >{verseNumber}</span>
                                  <span className="flex-1">{selectedTranslation === 'he_heb_strong.json' ? renderWithStrongs(verse, showGlosses) : renderWithGlosses(showPane2Syllables ? syllabifyText(verse) : verse, showGlosses)}</span>
                                  {pane1Hidden && (
                                    <input
                                      type="checkbox"
                                      data-verse-cb={verseNumber}
                                      data-verse-book={selAbbrev}
                                      data-verse-chapter={effectiveChapter}
                                      checked={p2Selected}
                                      disabled={!dropboxAccessToken}
                                      onChange={() => toggleVerseSelected(selAbbrev, effectiveChapter, verseNumber)}
                                      title={!dropboxAccessToken ? 'Sign in to Dropbox to select verses' : p2Selected ? 'Unselect verse' : 'Select verse'}
                                      aria-label={`Select verse ${verseNumber}`}
                                      className={`ml-3 mt-2 h-5 w-5 flex-shrink-0 ${dropboxAccessToken ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'}`}
                                    />
                                  )}
                                </p>
                              </div>
                            );
                          });
                        } else {
                          return (
                            <div className="p-4 text-amber-600">
                              <p>Could not find matching {getTranslationShortName(rightPaneTranslation)} text for this book/chapter.</p>
                              <p className="mt-2 text-sm">
                                Book code: {selectedBook.abbrev}
                              </p>
                            </div>
                          );
                        }
                      })()
                    )}
                  </div>
              
              {/* Navigation buttons for KJV panel */}
                  <div id="pane2-bottom-buttons" className="mt-10 flex justify-between pb-4">
                    {(() => {
                      const p2Book = pane2Book || selectedBook;
                      const p2Chapter = pane2Chapter || selectedChapter;
                      if (!p2Book || p2Chapter <= 1) return <span />;
                      return (
                        <button
                          onClick={() => {
                            const prevChapter = p2Chapter - 1;
                            localStorage.removeItem('mobileScrollPosition');
                            setMobileScrollPosition(0);
                            setSelectedBook(p2Book);
                            setSelectedChapter(prevChapter);
                            setPane2Book(null);
                            setPane2Chapter(null);
                            setPrimaryReading({ book: p2Book, chapter: prevChapter });
                            setIsViewingCrossRef(false);
                            setTimeout(() => { handleHomeReset(); }, 100);
                          }}
                          className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
                        >
                          &lt; Previous Chapter
                        </button>
                      );
                    })()}

                    {/* Home button — scroll both panes to top */}
                    {renderSelectedOnlyButton()}

                    {(() => {
                      const p2Book = pane2Book || selectedBook;
                      const p2Chapter = pane2Chapter || selectedChapter;
                      if (!p2Book || p2Chapter >= p2Book.chapters.length) return null;
                      return (
                        <button
                          onClick={() => {
                            const nextChapter = p2Chapter + 1;
                            localStorage.removeItem('mobileScrollPosition');
                            setMobileScrollPosition(0);
                            // Sync both panes to pane 2's next chapter
                            setSelectedBook(p2Book);
                            setSelectedChapter(nextChapter);
                            setPane2Book(null);
                            setPane2Chapter(null);
                            setPrimaryReading({ book: p2Book, chapter: nextChapter });
                            setIsViewingCrossRef(false);
                            setTimeout(() => { handleHomeReset(); }, 100);
                          }}
                          className="bg-white bg-opacity-80 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded px-8 py-4 shadow text-xl"
                        >
                          Next Chapter (m,;e) &gt;
                        </button>
                      );
                    })()}

                    {/* Next Book button - appears when at last chapter but not at last book */}
                    {selectedBook && selectedChapter === selectedBook.chapters.length && bibleData && (() => {
                      const currentBookIndex = bibleData.findIndex(b => b.abbrev === selectedBook.abbrev);
                      return currentBookIndex !== -1 && currentBookIndex < bibleData.length - 1;
                    })() && (
                      <button
                        onClick={() => {
                          // Clear mobile scroll position immediately to prevent restoration
                          localStorage.removeItem('mobileScrollPosition');
                          setMobileScrollPosition(0);
                          
                          const currentBookIndex = bibleData.findIndex(b => b.abbrev === selectedBook.abbrev);
                          if (currentBookIndex !== -1 && currentBookIndex < bibleData.length - 1) {
                            const nextBook = bibleData[currentBookIndex + 1];
                            console.log("Next Book clicked (KJV panel):", { 
                              currentBook: selectedBook.abbrev, 
                              nextBook: nextBook.abbrev,
                              nextBookChapters: nextBook.chapters?.length 
                            });
                            
                            // Ensure the next book has valid chapter data
                            if (nextBook && nextBook.chapters && nextBook.chapters.length > 0) {
                              setSelectedBook(nextBook);
                              setTimeout(() => {
                                handleChapterSelect(1, true);
                              }, 100);
                            } else {
                              console.error("Next book has invalid chapter data:", nextBook);
                            }
                          }
                          
                          // Reset all scroll state after content loads
                          setTimeout(() => {
                            handleHomeReset();
                          }, 100);
                        }}
                        className="bg-white bg-opacity-80 border border-orange-300 hover:bg-orange-100 text-orange-700 font-bold rounded px-8 py-4 shadow text-xl"
                      >
                        Next Book (1,2,3) &gt;
                      </button>
                    )}
                  </div>
                  <div className="text-center text-gray-400 text-xs pb-2">-/+ pageup/down</div>
                </div>
              )}
            </div>
          </div>
        )}
            </>
          )}
        </div>
      </div>

      {/* Verse Grid TTS Right Sidebar */}
      {showVerseGrid && (() => {
        const abbrev = primaryReading.book ? primaryReading.book.abbrev : null;
        const chapterIdx = (primaryReading.chapter || 1) - 1;
        const bookObj = abbrev && chineseBibleData ? chineseBibleData.find(b => b.abbrev === abbrev) : null;
        const verses = bookObj && bookObj.chapters[chapterIdx] ? bookObj.chapters[chapterIdx] : [];
        const bookName = abbrev ? getBookName(abbrev) : '';
        return (
          <div className={`${isMobileView || isTabletView ? 'w-24' : 'w-64'} ${isDarkMode ? 'bg-gray-800 text-white border-l border-gray-700' : 'bg-white border-l border-gray-200'} overflow-y-auto flex flex-col`}>
            <div className={`p-2 border-b ${isDarkMode ? 'border-gray-700' : 'border-gray-200'} flex justify-between items-center`}>
              <h3 className="text-sm font-semibold truncate flex-1">
                {bookName} {primaryReading.chapter}
              </h3>
              <button
                onClick={closeVerseGrid}
                className={`p-1 rounded-full ${isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200'} focus:outline-none ml-1`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-2 flex-1 overflow-y-auto">
              {verses.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(1, 1fr)', gap: 6 }}>
                  {verses.map((_, idx) => {
                    const vNum = idx + 1;
                    const isCantonese = sidebarLang === 'cant';
                    const isSpeaking = speakingVerseNumber && speakingVerseNumber.verse === vNum &&
                      speakingVerseNumber.lang === (isCantonese ? 'cantonese' : 'mandarin');
                    return (
                      <button
                        key={vNum}
                        onClick={() => speakVerseInGrid(vNum, isCantonese ? 'cantonese' : 'mandarin')}
                        style={{
                          width: '100%', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 14, fontWeight: 600, borderRadius: 8, cursor: 'pointer',
                          transition: 'all 0.15s',
                          border: isCantonese ? '2px solid' : 'none',
                          background: isSpeaking ? (isCantonese ? '#f59e0b' : '#3b82f6') : (isDarkMode ? '#3a3a3a' : '#f0f0f0'),
                          borderColor: isCantonese ? (isSpeaking ? '#f59e0b' : (isDarkMode ? '#6b5b3a' : '#e0c090')) : 'transparent',
                          color: isSpeaking ? 'white' : (isDarkMode ? '#d0d0d0' : '#333'),
                          boxShadow: isSpeaking ? `0 0 12px rgba(${isCantonese ? '245,158,11' : '59,130,246'},0.5)` : 'none'
                        }}
                      >
                        {vNum}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className={`text-center text-sm ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  {chineseBibleData ? 'No verses found.' : 'Loading...'}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Spanish Verse Grid TTS Right Sidebar */}
      {showSpanishGrid && (() => {
        const abbrev = primaryReading.book ? primaryReading.book.abbrev : null;
        const chapterIdx = (primaryReading.chapter || 1) - 1;
        const bookObj = abbrev && spanishBibleData ? spanishBibleData.find(b => b.abbrev === abbrev) : null;
        const verses = bookObj && bookObj.chapters[chapterIdx] ? bookObj.chapters[chapterIdx] : [];
        const bookName = abbrev ? getBookName(abbrev) : '';
        return (
          <div className={`${isMobileView || isTabletView ? 'w-24' : 'w-64'} ${isDarkMode ? 'bg-gray-800 text-white border-l border-gray-700' : 'bg-white border-l border-gray-200'} overflow-y-auto flex flex-col`}>
            <div className={`p-2 border-b ${isDarkMode ? 'border-gray-700' : 'border-gray-200'} flex justify-between items-center`}>
              <h3 className="text-sm font-semibold truncate flex-1">
                {bookName} {primaryReading.chapter} <span className="text-orange-500">(ES)</span>
              </h3>
              <button
                onClick={closeSpanishGrid}
                className={`p-1 rounded-full ${isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200'} focus:outline-none ml-1`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-2 flex-1 overflow-y-auto">
              {verses.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(1, 1fr)', gap: 6 }}>
                  {verses.map((_, idx) => {
                    const vNum = idx + 1;
                    const isSpeaking = speakingSpanishVerse === vNum;
                    return (
                      <button
                        key={vNum}
                        onClick={() => speakVerseInSpanishGrid(vNum)}
                        style={{
                          width: '100%', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 14, fontWeight: 600, border: 'none', borderRadius: 8, cursor: 'pointer',
                          transition: 'all 0.15s',
                          background: isSpeaking ? '#f97316' : (isDarkMode ? '#3a3a3a' : '#f0f0f0'),
                          color: isSpeaking ? 'white' : (isDarkMode ? '#d0d0d0' : '#333'),
                          boxShadow: isSpeaking ? '0 0 12px rgba(249,115,22,0.5)' : 'none'
                        }}
                      >
                        {vNum}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className={`text-center text-sm ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  {spanishBibleData ? 'No verses found.' : 'Loading...'}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Hebrew Verse Grid TTS Right Sidebar */}
      {showHebrewGrid && (() => {
        const abbrev = primaryReading.book ? primaryReading.book.abbrev : null;
        const chapterIdx = (primaryReading.chapter || 1) - 1;
        const bookObj = abbrev && hebrewNikkudData ? hebrewNikkudData.find(b => b.abbrev === abbrev) : null;
        const verses = bookObj && bookObj.chapters[chapterIdx] ? bookObj.chapters[chapterIdx] : [];
        const bookName = abbrev ? getBookName(abbrev) : '';
        return (
          <div className={`${isMobileView || isTabletView ? 'w-24' : 'w-64'} ${isDarkMode ? 'bg-gray-800 text-white border-l border-gray-700' : 'bg-white border-l border-gray-200'} overflow-y-auto flex flex-col`}>
            <div className={`p-2 border-b ${isDarkMode ? 'border-gray-700' : 'border-gray-200'} flex justify-between items-center`}>
              <h3 className="text-sm font-semibold truncate flex-1">
                {bookName} {primaryReading.chapter} <span className="text-indigo-500">(HE)</span>
              </h3>
              <button
                onClick={closeHebrewGrid}
                className={`p-1 rounded-full ${isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200'} focus:outline-none ml-1`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-2 flex-1 overflow-y-auto">
              {verses.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(1, 1fr)', gap: 6 }}>
                  {verses.map((_, idx) => {
                    const vNum = idx + 1;
                    const isSpeaking = speakingHebrewVerse === vNum;
                    return (
                      <button
                        key={vNum}
                        onClick={() => speakVerseInHebrewGrid(vNum)}
                        style={{
                          width: '100%', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 14, fontWeight: 600, border: 'none', borderRadius: 8, cursor: 'pointer',
                          transition: 'all 0.15s',
                          background: isSpeaking ? '#6366f1' : (isDarkMode ? '#3a3a3a' : '#f0f0f0'),
                          color: isSpeaking ? 'white' : (isDarkMode ? '#d0d0d0' : '#333'),
                          boxShadow: isSpeaking ? '0 0 12px rgba(99,102,241,0.5)' : 'none'
                        }}
                      >
                        {vNum}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className={`text-center text-sm ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  {hebrewNikkudData ? 'No verses found for this book.' : 'Loading...'}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* French Verse Grid TTS Right Sidebar */}
      {showFrenchGrid && (() => {
        const abbrev = primaryReading.book ? primaryReading.book.abbrev : null;
        const chapterIdx = (primaryReading.chapter || 1) - 1;
        const bookObj = abbrev && frenchBibleData ? frenchBibleData.find(b => b.abbrev === abbrev) : null;
        const verses = bookObj && bookObj.chapters[chapterIdx] ? bookObj.chapters[chapterIdx] : [];
        const bookName = abbrev ? getBookName(abbrev) : '';
        return (
          <div className={`${isMobileView || isTabletView ? 'w-24' : 'w-64'} ${isDarkMode ? 'bg-gray-800 text-white border-l border-gray-700' : 'bg-white border-l border-gray-200'} overflow-y-auto flex flex-col`}>
            <div className={`p-2 border-b ${isDarkMode ? 'border-gray-700' : 'border-gray-200'} flex justify-between items-center`}>
              <h3 className="text-sm font-semibold truncate flex-1">
                {bookName} {primaryReading.chapter} <span className="text-blue-600">(FR)</span>
              </h3>
              <button
                onClick={closeFrenchGrid}
                className={`p-1 rounded-full ${isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200'} focus:outline-none ml-1`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-2 flex-1 overflow-y-auto">
              {verses.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(1, 1fr)', gap: 6 }}>
                  {verses.map((_, idx) => {
                    const vNum = idx + 1;
                    const isSpeaking = speakingFrenchVerse === vNum;
                    return (
                      <button
                        key={vNum}
                        onClick={() => speakVerseInFrenchGrid(vNum)}
                        style={{
                          width: '100%', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 14, fontWeight: 600, border: 'none', borderRadius: 8, cursor: 'pointer',
                          transition: 'all 0.15s',
                          background: isSpeaking ? '#2563eb' : (isDarkMode ? '#3a3a3a' : '#f0f0f0'),
                          color: isSpeaking ? 'white' : (isDarkMode ? '#d0d0d0' : '#333'),
                          boxShadow: isSpeaking ? '0 0 12px rgba(37,99,235,0.5)' : 'none'
                        }}
                      >
                        {vNum}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className={`text-center text-sm ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  {frenchBibleData ? 'No verses found.' : 'Loading...'}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Reference Prompt Modal */}
      {showRefPrompt && (() => {
        const refs = refPromptValue.split(/[,;]/).map(r => r.trim()).filter(r => r);
        const validRefs = refs.map(r => ({ raw: r, parsed: parseSingleBibleRef(r) })).filter(r => r.parsed);
        // Helper: add current chapter + valid refs from input to history (replaces existing same book+chapter)
        const addToHistory = () => {
          setRefHistory(prev => {
            // Collect keys that will be newly added so we can remove old duplicates
            const newKeys = new Set();
            const toAdd = [];
            // Add current chapter first
            if (selectedBook && selectedChapter) {
              const curKey = `${selectedBook.abbrev}_${selectedChapter}`;
              const curLabel = `${getBookName(selectedBook.abbrev)} ${selectedChapter}`;
              toAdd.push({ raw: curLabel, parsed: { abbrev: selectedBook.abbrev, chapter: selectedChapter } });
              newKeys.add(curKey);
            }
            // Then add typed refs
            for (const r of validRefs) {
              const key = `${r.parsed.abbrev}_${r.parsed.chapter}`;
              toAdd.push({ raw: r.raw, parsed: r.parsed });
              newKeys.add(key);
            }
            if (toAdd.length === 0) return prev;
            // Remove old entries that match the same book+chapter, then append new ones
            const filtered = prev.filter(h => !newKeys.has(`${h.parsed.abbrev}_${h.parsed.chapter}`));
            return [...filtered, ...toAdd];
          });
        };
        const nkjvUrl = (ref) => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=NKJV`;
        const goToRef = (item) => { navigateToRefWithHighlight(item.ref); setShowRefPrompt(false); };
        // "Psalm 93:3-4, Isaiah 17:12" → [{ref:'Psalms 93:3-4'},{ref:'Isaiah 17:12'}]. Keeps verses; a bare "6" after a verse ref
        // means another verse in that chapter, and a bare chapter number means a chapter of the current book.
        const parseTypedRefs = (val) => {
          const out = [];
          const seen = new Set();
          let last = null;
          for (const token of val.split(/[,;\n]+/).map(t => t.trim()).filter(Boolean)) {
            let abbrev, chapter, verseStr = '';
            const parsed = parseSingleBibleRef(token);
            const vm = token.match(/:\s*(\d+)(?:\s*[-\u2013]\s*(\d+))?/);
            if (parsed) {
              abbrev = parsed.abbrev; chapter = parsed.chapter;
              if (vm) verseStr = vm[2] ? `${vm[1]}-${vm[2]}` : vm[1];
              last = { abbrev, chapter, hasVerse: !!vm };
            } else {
              const m = token.match(/^(\d+)(?:\s*[-\u2013]\s*(\d+))?$/);
              if (!m) continue;
              if (last && last.hasVerse) {
                abbrev = last.abbrev; chapter = last.chapter; verseStr = m[2] ? `${m[1]}-${m[2]}` : m[1];
              } else if (selectedBook && !m[2]) {
                abbrev = selectedBook.abbrev; chapter = parseInt(m[1]);
                last = { abbrev, chapter, hasVerse: false };
              } else continue;
            }
            const ref = `${getBookName(abbrev)} ${chapter}${verseStr ? ':' + verseStr : ''}`;
            if (seen.has(ref)) continue;
            seen.add(ref);
            out.push({ ref });
          }
          return out;
        };
        return (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowRefPrompt(false); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 450, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>Go to Reference</h3>
            {/* Text Paste Area */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: isDarkMode ? '#999' : '#888', fontWeight: 600 }}>Paste paragraphs</span>
                {textPasteContent && (
                  <button
                    onClick={() => { setTextPasteContent(''); setTextParsedRefs([]); }}
                    style={{ fontSize: 11, color: isDarkMode ? '#f87171' : '#dc2626', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, padding: '2px 6px' }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: isDarkMode ? '#666' : '#aaa', fontStyle: 'italic', lineHeight: 1.4 }}>
                    Regex:
                  </span>
                  <select
                    value={refRegexMode}
                    onChange={(e) => { setRefRegexMode(e.target.value); localStorage.setItem('bibleRefRegexMode', e.target.value); }}
                    style={{
                      fontSize: 11, padding: '2px 4px', borderRadius: 4,
                      border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`,
                      background: isDarkMode ? '#333' : '#fff',
                      color: isDarkMode ? '#e0e0e0' : '#333',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="standard">Standard</option>
                    <option value="parenthesized">Parenthesized (Luke 13:24)</option>
                    <option value="logos">Logos Wilson</option>
                  </select>
                </div>
                {textPasteContent && (
                  <button
                    onClick={() => {
                      if (!textPasteContent) return;
                      let found = extractRefsFromText(refRegexMode, textPasteContent);
                      // If the selected mode found nothing, automatically try the other modes in the
                      // dropdown (standard → parenthesized → logos) and switch to whichever one works.
                      if (found.length === 0) {
                        const fallbackOrder = ['standard', 'parenthesized', 'logos'].filter(m => m !== refRegexMode);
                        for (const mode of fallbackOrder) {
                          const attempt = extractRefsFromText(mode, textPasteContent);
                          if (attempt.length > 0) {
                            found = attempt;
                            setRefRegexMode(mode);
                            localStorage.setItem('bibleRefRegexMode', mode);
                            break;
                          }
                        }
                      }
                      if (found.length > 0) {
                        // Replace History with just this paste's refs, rather than appending to whatever was there before.
                        setRefHistory(found);
                      } else {
                        window.alert('No verse references found in the pasted text.');
                      }
                    }}
                    style={{ fontSize: 11, color: isDarkMode ? '#86efac' : '#16a34a', background: isDarkMode ? '#1a2e1a' : '#f0fff0', border: `1px solid ${isDarkMode ? '#166534' : '#bbf7d0'}`, borderRadius: 4, cursor: 'pointer', fontWeight: 600, padding: '3px 10px', whiteSpace: 'nowrap' }}
                  >
                    Find Verses
                  </button>
                )}
              </div>
              <textarea
                autoFocus
                value={textPasteContent}
                onChange={(e) => {
                  // Strip BibleGateway links down to their passage ("...search=Genesis%2014&version=NIV" → "Genesis 14")
                  const val = e.target.value.replace(/https?:\/\/(?:www\.)?biblegateway\.com\/passage\/?\?[^\s]*/gi, (url) => {
                    const m = url.match(/[?&]search=([^&#\s]+)/i);
                    if (!m) return url;
                    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (err) { return url; }
                  });
                  setTextPasteContent(val);
                  const typed = parseTypedRefs(val);
                  setTextParsedRefs(typed.length > 0 ? typed : parseDropboxVerseFile(val));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setShowRefPrompt(false); }
                  else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    const typed = parseTypedRefs(e.currentTarget.value);
                    if (typed.length > 0) { e.preventDefault(); goToRef(typed[0]); }
                  }
                }}
                placeholder={'Type or paste refs, e.g. Psalm 93:3-4, Isaiah 17:12  (Enter = go to first, Esc = close)'}
                style={{
                  width: '100%', minHeight: 72, padding: 10, fontSize: 13, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`,
                  borderRadius: 6, background: isDarkMode ? '#333' : '#fff', color: isDarkMode ? '#e0e0e0' : '#333',
                  boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.4
                }}
              />
              {textParsedRefs.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {textParsedRefs.map((item, i) => (
                    <span key={`${i}-${item.ref}`} style={{ display: 'inline-flex', alignItems: 'stretch', gap: 4 }}>
                      <button
                        onClick={() => goToRef(item)}
                        style={{ padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, borderRadius: 6, background: isDarkMode ? '#383838' : '#f0f4ff', color: isDarkMode ? '#93c5fd' : '#1d4ed8' }}
                        title={`Go to ${item.ref}${i === 0 ? ' (Enter)' : ''}`}
                      >{item.ref}</button>
                      <a
                        href={nkjvUrl(item.ref)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${item.ref} in BibleGateway NKJV`}
                        style={{ display: 'inline-flex', alignItems: 'center', padding: '5px 10px', fontSize: 12, fontWeight: 600, textDecoration: 'none', cursor: 'pointer', whiteSpace: 'nowrap', border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, borderRadius: 6, background: isDarkMode ? '#383838' : '#f0f4ff', color: isDarkMode ? '#93c5fd' : '#1d4ed8' }}
                      >NKJV-out</a>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Persistent history buttons above input */}
            {refHistory.length > 0 && (
              <div style={{ marginTop: 14, borderTop: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, paddingTop: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 11, color: isDarkMode ? '#999' : '#888', fontWeight: 600 }}>History</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={() => {
                        if (!bibleData) return;
                        const lines = [];
                        for (const h of refHistory) {
                          const verseMatch = h.raw.match(/:(\d+)(?:\s*[-–]\s*(\d+))?/);
                          if (!verseMatch) continue;
                          const parsed = parseSingleBibleRef(h.raw);
                          if (!parsed) continue;
                          const book = bibleData.find(b => b.abbrev === parsed.abbrev);
                          if (!book || !book.chapters) continue;
                          const ch = book.chapters[parsed.chapter - 1];
                          if (!ch) continue;
                          const fullBookName = getBookName(parsed.abbrev);
                          const start = parseInt(verseMatch[1]);
                          const end = verseMatch[2] ? parseInt(verseMatch[2]) : start;
                          for (let v = start; v <= end; v++) {
                            if (ch[v - 1]) lines.push(`${fullBookName} ${parsed.chapter}:${v} — ${ch[v - 1]}`);
                          }
                        }
                        if (lines.length > 0) {
                          const addition = lines.join('\n');
                          try { navigator.clipboard.writeText(addition); } catch (err) {}
                        }
                      }}
                      style={{ fontSize: 11, color: isDarkMode ? '#86efac' : '#16a34a', background: isDarkMode ? '#1a2e1a' : '#f0fff0', border: `1px solid ${isDarkMode ? '#166534' : '#bbf7d0'}`, borderRadius: 4, cursor: 'pointer', fontWeight: 600, padding: '3px 10px' }}
                    >
                      Print
                    </button>
                    <button
                      onClick={() => { setRefHistory([]); localStorage.removeItem('bibleRefHistory'); }}
                      style={{ fontSize: 11, color: isDarkMode ? '#f87171' : '#dc2626', background: isDarkMode ? '#3b1c1c' : '#fef2f2', border: `1px solid ${isDarkMode ? '#7f1d1d' : '#fecaca'}`, borderRadius: 4, cursor: 'pointer', fontWeight: 600, padding: '3px 10px' }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {refHistory.map((h, i) => (
                    <span key={i} style={{ display: 'inline-flex', alignItems: 'stretch', gap: 4 }}>
                      <button
                        onClick={() => goToRef({ ref: h.raw })}
                        style={{ padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, borderRadius: 6, background: isDarkMode ? '#383838' : '#f0f4ff', color: isDarkMode ? '#93c5fd' : '#1d4ed8' }}
                        title={`Go to ${h.raw}`}
                      >{h.raw}</button>
                      <a
                        href={nkjvUrl(h.raw)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${h.raw} in BibleGateway NKJV`}
                        style={{ display: 'inline-flex', alignItems: 'center', padding: '5px 10px', fontSize: 12, fontWeight: 600, textDecoration: 'none', cursor: 'pointer', whiteSpace: 'nowrap', border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, borderRadius: 6, background: isDarkMode ? '#383838' : '#f0f4ff', color: isDarkMode ? '#93c5fd' : '#1d4ed8' }}
                      >↗</a>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Scripture Writing — fixed floating panel at bottom of screen */}
      {isFeatureVisible('scriptureWriting') && showScriptureWriting && (
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 9000, boxShadow: '0 -4px 24px rgba(0,0,0,0.18)', background: isDarkMode ? '#1a1a2e' : isSepiaMode ? '#f4ecd8' : '#ffffff', borderTop: `2px solid ${isDarkMode ? '#4f46e5' : isSepiaMode ? '#c4b89a' : '#6366f1'}` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px 4px', borderBottom: `1px solid ${isDarkMode ? '#374151' : isSepiaMode ? '#d4c4a0' : '#e5e7eb'}` }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#a5b4fc' : isSepiaMode ? '#7a6a4a' : '#6366f1', letterSpacing: '0.03em' }}>Scripture Writing</span>
              <span style={{ fontSize: 10, color: isDarkMode ? '#6b7280' : '#9ca3af' }}>tab to scroll</span>
            </span>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {/* Font size controls */}
              <button
                onClick={() => { const n = Math.max(10, scriptureFontSize - 1); setScriptureFontSize(n); try { localStorage.setItem('scripture-font-size', n); } catch (e) {} }}
                style={{ fontSize: 13, fontWeight: 700, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: `1px solid ${isDarkMode ? '#374151' : '#d1d5db'}`, cursor: 'pointer', padding: '1px 7px', borderRadius: 3, lineHeight: 1.4 }}
                title="Decrease font size"
              >A−</button>
              <span style={{ fontSize: 11, color: isDarkMode ? '#6b7280' : '#9ca3af', minWidth: 24, textAlign: 'center' }}>{scriptureFontSize}</span>
              <button
                onClick={() => { const n = Math.min(32, scriptureFontSize + 1); setScriptureFontSize(n); try { localStorage.setItem('scripture-font-size', n); } catch (e) {} }}
                style={{ fontSize: 13, fontWeight: 700, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: `1px solid ${isDarkMode ? '#374151' : '#d1d5db'}`, cursor: 'pointer', padding: '1px 7px', borderRadius: 3, lineHeight: 1.4 }}
                title="Increase font size"
              >A+</button>
              {/* Left margin controls */}
              <button
                onClick={() => { const n = Math.max(0, scriptureMargin - 10); setScriptureMargin(n); try { localStorage.setItem('scripture-margin', n); } catch (e) {} }}
                style={{ fontSize: 11, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: `1px solid ${isDarkMode ? '#374151' : '#d1d5db'}`, cursor: 'pointer', padding: '1px 7px', borderRadius: 3, lineHeight: 1.4, fontFamily: 'monospace' }}
                title="Decrease left margin"
              >←</button>
              <span style={{ fontSize: 11, color: isDarkMode ? '#6b7280' : '#9ca3af', minWidth: 28, textAlign: 'center' }}>{scriptureMargin}%</span>
              <button
                onClick={() => { const n = Math.min(70, scriptureMargin + 10); setScriptureMargin(n); try { localStorage.setItem('scripture-margin', n); } catch (e) {} }}
                style={{ fontSize: 11, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: `1px solid ${isDarkMode ? '#374151' : '#d1d5db'}`, cursor: 'pointer', padding: '1px 7px', borderRadius: 3, lineHeight: 1.4, fontFamily: 'monospace' }}
                title="Increase left margin (push text right)"
              >→</button>
              {/* Copy, Clear and close */}
              <button
                onClick={() => { try { navigator.clipboard.writeText(scriptureText); } catch (e) {} }}
                style={{ fontSize: 11, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: `1px solid ${isDarkMode ? '#374151' : '#d1d5db'}`, cursor: 'pointer', padding: '2px 8px', borderRadius: 3 }}
                title="Copy text to clipboard"
              >Copy</button>
              <button
                onClick={() => { setScriptureText(''); try { localStorage.removeItem('scripture-writing-text'); } catch (e) {} }}
                style={{ fontSize: 11, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: `1px solid ${isDarkMode ? '#374151' : '#d1d5db'}`, cursor: 'pointer', padding: '2px 8px', borderRadius: 3 }}
              >Clear</button>
              <button
                onClick={() => setShowScriptureWriting(false)}
                style={{ fontSize: 14, fontWeight: 700, color: isDarkMode ? '#9ca3af' : '#6b7280', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px', lineHeight: 1 }}
                title="Close"
              >✕</button>
            </div>
          </div>
          <textarea
            value={scriptureText}
            onChange={(e) => { const v = e.target.value; setScriptureText(v); try { localStorage.setItem('scripture-writing-text', v); } catch (e) {} }}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                const pane = kjvContentRef.current;
                if (!pane) return;
                const paneRect = pane.getBoundingClientRect();
                let topVerse = 1;
                for (let i = 1; i <= 200; i++) {
                  const el = document.getElementById(`right-pane-verse-${i}`);
                  if (!el) break;
                  if (el.getBoundingClientRect().bottom > paneRect.top + 10) { topVerse = i; break; }
                }
                const targetEl = document.getElementById(`right-pane-verse-${topVerse + 3}`);
                if (targetEl) {
                  pane.scrollTo({ top: targetEl.getBoundingClientRect().top - paneRect.top + pane.scrollTop - 10, behavior: 'smooth' });
                } else {
                  pane.scrollTop = Math.min(pane.scrollHeight - pane.clientHeight, pane.scrollTop + 80);
                }
              }
            }}
            placeholder="Write scripture here..."
            style={{
              width: '100%',
              height: 160,
              resize: 'vertical',
              paddingTop: 10,
              paddingBottom: 10,
              paddingRight: 14,
              paddingLeft: `calc(${scriptureMargin}% + 14px)`,
              fontSize: scriptureFontSize,
              lineHeight: 1.6,
              background: isDarkMode ? '#111827' : isSepiaMode ? '#fdf6e3' : '#f9fafb',
              color: isDarkMode ? '#e5e7eb' : isSepiaMode ? '#5a5a5a' : '#111827',
              border: 'none',
              outline: 'none',
              fontFamily: 'inherit',
              boxSizing: 'border-box',
              display: 'block',
            }}
          />
        </div>
      )}

      {/* Feature Toggle Modal */}
      {showFeatureToggleModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowFeatureToggleModal(false); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a3a' : 'white', borderRadius: 12, padding: 24, maxWidth: 560, width: '90%', maxHeight: '80vh', overflowY: 'auto', boxShadow: '0 10px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: '1.2em', color: isDarkMode ? '#e0e0e0' : '#333' }}>Toggle Buttons</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => {
                    const allOn = Object.fromEntries(allFeatureKeys.map(k => [k, true]));
                    setVisibleFeatures(allOn);
                    localStorage.setItem('bible-visible-features', JSON.stringify(allOn));
                  }}
                  style={{ padding: '4px 12px', fontSize: 12, background: '#4ade80', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}
                >
                  All On
                </button>
                <button
                  onClick={() => {
                    const allOff = Object.fromEntries(allFeatureKeys.map(k => [k, false]));
                    setVisibleFeatures(allOff);
                    localStorage.setItem('bible-visible-features', JSON.stringify(allOff));
                  }}
                  style={{ padding: '4px 12px', fontSize: 12, background: '#f87171', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}
                >
                  All Off
                </button>
                <button onClick={() => setShowFeatureToggleModal(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: isDarkMode ? '#aaa' : '#666' }}>X</button>
              </div>
            </div>
            {/* Navbar buttons section */}
            <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#8899bb' : '#667eea', paddingLeft: 4 }}>Navbar</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 16 }}>
              {(() => {
                const excludedKeys = ['qa','quiz','words','recite','cursive','breathe','repeat','goTextR','oaiKey','oaiRead','kjvRead','ttsChpCopy','fontPlus'];
                const fontPairOn = visibleFeatures['fontMinus'] !== false && visibleFeatures['fontPlus'] !== false;
                return allFeatureKeys.filter(k => !excludedKeys.includes(k)).sort(byFeatureLabel).map(key => {
                  if (key === 'fontMinus') {
                    return (
                      <label key="font-pair" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: fontPairOn ? (isDarkMode ? '#3a3a5a' : '#f0f7ff') : (isDarkMode ? '#1a1a2a' : '#f5f5f5'), border: `1px solid ${fontPairOn ? '#667eea' : (isDarkMode ? '#444' : '#ddd')}` }}
                        onClick={() => { const next = !fontPairOn; setVisibleFeatures(prev => { const updated = { ...prev, fontMinus: next, fontPlus: next }; localStorage.setItem('bible-visible-features', JSON.stringify(updated)); return updated; }); }}>
                        <input type="checkbox" checked={fontPairOn} onChange={() => {}} style={{ accentColor: '#667eea' }} />
                        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <span style={{ fontSize: 13, color: isDarkMode ? '#e0e0e0' : '#333' }}><span style={{ color: isDarkMode ? '#aaa' : '#777' }}>font:</span> − +</span>
                          <span style={{ fontSize: 10.5, lineHeight: 1.3, marginTop: 2, color: isDarkMode ? '#9aa' : '#888' }}>{featureDescriptions.fontMinus}</span>
                        </span>
                      </label>
                    );
                  }
                  return (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: visibleFeatures[key] !== false ? (isDarkMode ? '#3a3a5a' : '#f0f7ff') : (isDarkMode ? '#1a1a2a' : '#f5f5f5'), border: `1px solid ${visibleFeatures[key] !== false ? '#667eea' : (isDarkMode ? '#444' : '#ddd')}` }}>
                      <input type="checkbox" checked={visibleFeatures[key] !== false} onChange={() => toggleFeature(key)} style={{ accentColor: '#667eea' }} />
                      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                        <span style={{ fontSize: 13, color: isDarkMode ? '#e0e0e0' : '#333' }}>{featureLabels[key] || key}</span>
                        {featureDescriptions[key] && <span style={{ fontSize: 10.5, lineHeight: 1.3, marginTop: 2, color: isDarkMode ? '#9aa' : '#888' }}>{featureDescriptions[key]}</span>}
                      </span>
                    </label>
                  );
                });
              })()}
            </div>

            {/* Quick links to books with rhyme summaries */}
            <div style={{ borderTop: `2px solid ${isDarkMode ? '#555' : '#ddd'}`, marginTop: 12, marginBottom: 12 }} />
            <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#bb8899' : '#e06688', paddingLeft: 4 }}>Rhyme Books ({rhymeBooks.length})</div>
            <div style={{ margin: '0 0 8px', fontSize: 11, color: isDarkMode ? '#aaa' : '#777' }}>Open a book at chapter 1 with Bible Rhyme in pane 2.</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginBottom: 16 }}>
              {rhymeBooks.map(book => {
                const isActive = selectedBook?.abbrev === book.abbrev && rightPaneTranslation === 'en_rhyme.json';
                return (
                  <button
                    key={book.abbrev}
                    onClick={() => handleOpenRhymeBook(book.abbrev)}
                    title={`Open ${book.name} in Bible Rhyme`}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, padding: '7px 8px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${isActive ? '#e06688' : (isDarkMode ? '#555' : '#ddd')}`, background: isActive ? (isDarkMode ? '#4a3a3a' : '#fff0f5') : (isDarkMode ? '#3a3a4a' : '#f8f8f8'), color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'left', fontSize: 12 }}
                  >
                    <span>{book.name}</span>
                    <span style={{ color: isDarkMode ? '#aaa' : '#888', fontSize: 10, whiteSpace: 'nowrap' }}>{book.chapters} ch</span>
                  </button>
                );
              })}
            </div>

            {/* Bible Rhymes songs */}
            <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#bb8899' : '#e06688', paddingLeft: 4 }}>Bible Rhymes (7 tracks)</div>
            <div style={{ margin: '0 0 8px', fontSize: 11, color: isDarkMode ? '#aaa' : '#777' }}>Rhyme chapters rendered as tracks. Tap a track for the lyric sheet and a player.</div>
            <button
              onClick={() => { setShowFeatureToggleModal(false); setShowRhymeSongsModal(true); }}
              title="Open Bible Rhymes"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8, padding: '8px 10px', marginBottom: 16, borderRadius: 6, cursor: 'pointer', border: `1px solid ${isDarkMode ? '#e06688' : '#e06688'}`, background: isDarkMode ? '#4a3a3a' : '#fff0f5', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'left' }}
            >
              <span style={{ fontSize: 13 }}>&#127908; Open Bible Rhymes</span>
              <span style={{ fontSize: 10, color: isDarkMode ? '#aaa' : '#888', whiteSpace: 'nowrap' }}>Isaiah, Ruth, Jonah, Esther</span>
            </button>

            {/* Mobile page-down button side */}
            <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#8899bb' : '#667eea', paddingLeft: 4 }}>Mobile</div>
            <button
              onClick={togglePageDownSide}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8, padding: '8px 10px', marginBottom: 16, borderRadius: 6, cursor: 'pointer', border: '1px solid #ccc', background: isDarkMode ? '#3a3a4a' : '#f5f5f5', textAlign: 'left' }}
            >
              <span style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 13, color: isDarkMode ? '#e0e0e0' : '#333' }}>Page-down button side</span>
                <span style={{ fontSize: 10.5, lineHeight: 1.3, marginTop: 2, color: isDarkMode ? '#9aa' : '#888' }}>One page-down button on phones; tap to move it between the left and right edge.</span>
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#667eea', whiteSpace: 'nowrap' }}>{pageDownSide === 'left' ? '◀ Left' : 'Right ▶'}</span>
            </button>

            {/* Divider */}
            <div style={{ borderTop: `2px solid ${isDarkMode ? '#555' : '#ddd'}`, marginBottom: 12 }} />

            {/* TTS / Study buttons section */}
            <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#bb8899' : '#e06688', paddingLeft: 4 }}>TTS / Study Tools</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {['qa','quiz','words','recite','cursive','breathe','repeat','goTextR','oaiKey','oaiRead','kjvRead','ttsChpCopy'].sort(byFeatureLabel).map(key => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: visibleFeatures[key] !== false ? (isDarkMode ? '#4a3a3a' : '#fff0f5') : (isDarkMode ? '#1a1a2a' : '#f5f5f5'), border: `1px solid ${visibleFeatures[key] !== false ? '#e06688' : (isDarkMode ? '#444' : '#ddd')}` }}>
                  <input
                    type="checkbox"
                    checked={visibleFeatures[key] !== false}
                    onChange={() => toggleFeature(key)}
                    style={{ accentColor: '#e06688' }}
                  />
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                        <span style={{ fontSize: 13, color: isDarkMode ? '#e0e0e0' : '#333' }}>{featureLabels[key] || key}</span>
                        {featureDescriptions[key] && <span style={{ fontSize: 10.5, lineHeight: 1.3, marginTop: 2, color: isDarkMode ? '#9aa' : '#888' }}>{featureDescriptions[key]}</span>}
                      </span>
                </label>
              ))}
            </div>

            {/* Divider */}
            <div style={{ borderTop: `2px solid ${isDarkMode ? '#555' : '#ddd'}`, marginTop: 12, marginBottom: 12 }} />

            {/* Verse TTS Settings */}
            <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#88bb99' : '#48a868', paddingLeft: 4 }}>Verse TTS</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: verseTtsCanto ? (isDarkMode ? '#3a4a3a' : '#f0fff5') : (isDarkMode ? '#1a1a2a' : '#f5f5f5'), border: `1px solid ${verseTtsCanto ? '#48a868' : (isDarkMode ? '#444' : '#ddd')}` }}>
              <input
                type="checkbox"
                checked={verseTtsCanto}
                onChange={() => {
                  const next = !verseTtsCanto;
                  setVerseTtsCanto(next);
                  localStorage.setItem('bible-verse-tts-canto', String(next));
                }}
                style={{ accentColor: '#48a868' }}
              />
              <span style={{ fontSize: 13, color: isDarkMode ? '#e0e0e0' : '#333' }}>Cantonese (CUV)</span>
            </label>

            {/* Divider */}
            <div style={{ borderTop: `2px solid ${isDarkMode ? '#555' : '#ddd'}`, marginTop: 12, marginBottom: 12 }} />

            {/* TTS Tooltip Language Visibility */}
            <div style={{ marginBottom: 8, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: isDarkMode ? '#88aabb' : '#3388aa', paddingLeft: 4 }}>Verse TTS Tooltip Languages</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 4 }}>
              {[...TTS_TOOLTIP_LANGS].sort((a, b) => `${a.label} ${a.title}`.localeCompare(`${b.label} ${b.title}`)).map(l => (
                <label key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: isTtsLangVisible(l.key) ? (isDarkMode ? '#3a3a5a' : '#f0f7ff') : (isDarkMode ? '#1a1a2a' : '#f5f5f5'), border: `1px solid ${isTtsLangVisible(l.key) ? '#3388aa' : (isDarkMode ? '#444' : '#ddd')}` }}>
                  <input type="checkbox" checked={isTtsLangVisible(l.key)} onChange={() => toggleTtsLang(l.key)} style={{ accentColor: '#3388aa' }} />
                  <span style={{ fontSize: 13, color: isDarkMode ? '#e0e0e0' : '#333' }}>{l.label} {l.title}</span>
                </label>
              ))}
            </div>

            {/* Divider */}
            <div style={{ borderTop: `2px solid ${isDarkMode ? '#555' : '#ddd'}`, marginTop: 12, marginBottom: 12 }} />

            {/* Shortcuts button */}
            <button
              onClick={async () => {
                try {
                  const res = await fetch(`${getBaseUrl()}/shortcuts_explanation.json`);
                  const data = await res.json();
                  setShortcutsContent(data.content);
                } catch (e) {
                  setShortcutsContent('Could not load shortcuts_explanation.json');
                }
                setShowShortcutsModal(true);
              }}
              style={{ width: '100%', padding: '8px 0', background: isDarkMode ? '#3a3a5a' : '#667eea', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
            >
              Shortcuts
            </button>
          </div>
        </div>
      )}

      {/* Shortcuts Modal */}
      {showShortcutsModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowShortcutsModal(false); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a3a' : 'white', borderRadius: 12, padding: 24, width: '95%', maxWidth: 860, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 10px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333' }}>Shortcuts</h3>
              <button onClick={() => setShowShortcutsModal(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: isDarkMode ? '#aaa' : '#666' }}>X</button>
            </div>
            <pre style={{ flex: 1, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'monospace', fontSize: 13, lineHeight: 1.6, color: isDarkMode ? '#d0d0e0' : '#333', margin: 0, background: isDarkMode ? '#1a1a2a' : '#f7f7f7', borderRadius: 8, padding: 16 }}>
              {shortcutsContent}
            </pre>
          </div>
        </div>
      )}

      {/* Collection Modal */}
      {showCollectionModal && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) { setShowCollectionModal(false); setExpandedCollection(null); } }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '95%', maxWidth: 600, maxHeight: '80vh', overflow: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', position: 'relative' }}>
            <button
              onClick={() => { setShowCollectionModal(false); setExpandedCollection(null); }}
              style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 1, color: isDarkMode ? '#aaa' : '#666', fontSize: 20 }}
              title="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, margin: '0 0 16px' }}>
              <button
                onClick={() => setCollectionFontSize(s => Math.max(10, s - 2))}
                title="Decrease font size"
                style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
              >−</button>
              <h3 style={{ margin: 0, fontSize: '1.2em', color: isDarkMode ? '#e0e0e0' : '#333' }}>Select a Collection</h3>
              <button
                onClick={() => setCollectionFontSize(s => Math.min(30, s + 2))}
                title="Increase font size"
                style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
              >+</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {Object.keys(referenceCollections).map((name) => (
                <div key={name}>
                  <button
                    onClick={() => setExpandedCollection(expandedCollection === name ? null : name)}
                    style={{
                      width: '100%', padding: '14px 18px', fontSize: collectionFontSize, border: `2px solid ${expandedCollection === name ? '#667eea' : (isDarkMode ? '#444' : '#e0e0e0')}`,
                      borderRadius: expandedCollection === name ? '10px 10px 0 0' : 10, background: expandedCollection === name ? (isDarkMode ? '#3a3a5a' : '#f0f2ff') : (isDarkMode ? '#333' : 'white'), cursor: 'pointer',
                      textAlign: 'left', color: isDarkMode ? '#e0e0e0' : '#333', fontWeight: 600,
                      transition: 'all 0.2s', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}
                  >
                    {name}
                    <span style={{ fontSize: 12, opacity: 0.6 }}>{expandedCollection === name ? '▲' : '▼'}</span>
                  </button>
                  {expandedCollection === name && (
                    <div style={{
                      border: `2px solid #667eea`, borderTop: 'none', borderRadius: '0 0 10px 10px',
                      background: isDarkMode ? '#1e1e2e' : '#fafbff', padding: '8px 0'
                    }}>
                      {referenceCollections[name].split('\n').map(l => l.trim()).filter(l => l).map((ref, i) => {
                        const isLastClicked = lastCollectionClick.collection === name && lastCollectionClick.ref === ref;
                        const isPreviewOpen = collectionVersePreview && collectionVersePreview.collection === name && collectionVersePreview.ref === ref;
                        return (
                          <div key={i}>
                            <button
                              onClick={() => {
                                if (isPreviewOpen) {
                                  setCollectionVersePreview(null);
                                } else {
                                  const text = getVerseTextForRef(ref);
                                  setCollectionVersePreview({ ref, text: text || '(verse not found in current translation)', collection: name });
                                  setLastCollectionClick({ collection: name, ref });
                                }
                              }}
                              style={{
                                display: 'block', width: '100%', padding: '8px 18px', fontSize: collectionFontSize - 2,
                                border: 'none', cursor: 'pointer',
                                textAlign: 'left', fontWeight: isLastClicked ? 700 : 400,
                                transition: 'background 0.15s',
                                background: isLastClicked ? (isDarkMode ? '#3a3a2a' : '#fef9c3') : 'transparent',
                                color: isLastClicked ? (isDarkMode ? '#fde047' : '#854d0e') : (isDarkMode ? '#a0b0ff' : '#3355cc'),
                                borderLeft: isLastClicked ? '3px solid #eab308' : '3px solid transparent'
                              }}
                              onMouseEnter={(e) => { if (!isLastClicked) e.target.style.background = isDarkMode ? '#2a2a4a' : '#e8ecff'; }}
                              onMouseLeave={(e) => { if (!isLastClicked) e.target.style.background = 'transparent'; }}
                            >
                              {ref}
                            </button>
                            {isPreviewOpen && (
                              <div style={{ padding: '8px 18px 12px' }}>
                                <div style={{
                                  fontSize: collectionFontSize - 2, lineHeight: 1.7, color: isDarkMode ? '#d0d0d0' : '#333',
                                  fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic',
                                  padding: '12px 14px', borderRadius: 8,
                                  background: isDarkMode ? '#2a2a3a' : '#f8f7ff',
                                  border: `1px solid ${isDarkMode ? '#3a3a5a' : '#e0e0f0'}`,
                                  marginBottom: 8
                                }}>
                                  {collectionVersePreview.text}
                                </div>
                                <button
                                  onClick={() => {
                                    navigateToRefWithHighlight(ref);
                                    setCollectionVersePreview(null);
                                    setShowCollectionModal(false);
                                  }}
                                  style={{
                                    width: '100%', padding: '8px 16px', fontSize: 13, border: 'none', borderRadius: 8,
                                    background: 'linear-gradient(135deg, #667eea, #764ba2)', color: 'white',
                                    cursor: 'pointer', fontWeight: 700
                                  }}
                                >
                                  Go to {ref}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => { setShowCollectionModal(false); setExpandedCollection(null); }}
              style={{ marginTop: 16, width: '100%', padding: 12, fontSize: 15, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600 }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Repeat Modal */}
      {showRepeatModal && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) { if (repeatSpeaking) { speechSynthesis.cancel(); setRepeatSpeaking(false); } setShowRepeatModal(false); } }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '95%', maxWidth: 600, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', position: 'relative' }}>
            <button
              onClick={() => { if (repeatSpeaking) { speechSynthesis.cancel(); setRepeatSpeaking(false); } setShowRepeatModal(false); }}
              style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 1, color: isDarkMode ? '#aaa' : '#666', fontSize: 20 }}
              title="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <h3 style={{ margin: '0 0 16px', fontSize: '1.2em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>Repeat</h3>

            {/* Paste from clipboard buttons */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    setRepeatText(clip);
                  } catch (e) { console.error('Clipboard read failed', e); }
                }}
                style={{ flex: 1, padding: '10px 16px', fontSize: 14, border: 'none', borderRadius: 8, background: isDarkMode ? '#2a2a3a' : '#eef2ff', color: isDarkMode ? '#a5b4fc' : '#4338ca', cursor: 'pointer', fontWeight: 600 }}
              >
                📋 Paste (New)
              </button>
              <button
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    setRepeatText(prev => prev ? prev + '\n' + clip : clip);
                  } catch (e) { console.error('Clipboard read failed', e); }
                }}
                style={{ flex: 1, padding: '10px 16px', fontSize: 14, border: 'none', borderRadius: 8, background: isDarkMode ? '#3a3a2a' : '#fef3c7', color: isDarkMode ? '#fcd34d' : '#92400e', cursor: 'pointer', fontWeight: 600 }}
              >
                📋 Paste (Append)
              </button>
            </div>

            {/* Textarea */}
            <textarea
              value={repeatText}
              onChange={(e) => setRepeatText(e.target.value)}
              placeholder="Paste or type text here to have it read aloud..."
              style={{
                width: '100%', minHeight: 200, flex: 1, padding: 14, fontSize: 15, lineHeight: 1.7,
                border: `2px solid ${isDarkMode ? '#444' : '#ddd'}`, borderRadius: 10,
                background: isDarkMode ? '#1a1a2a' : '#fafafa', color: isDarkMode ? '#e0e0e0' : '#333',
                resize: 'vertical', fontFamily: 'Georgia, "Times New Roman", serif',
                outline: 'none', boxSizing: 'border-box'
              }}
            />

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button
                onClick={() => {
                  if (repeatSpeaking) {
                    speechSynthesis.cancel();
                    setRepeatSpeaking(false);
                    return;
                  }
                  const text = repeatText.trim();
                  if (!text) return;
                  const utterance = new SpeechSynthesisUtterance(text);
                  utterance.onend = () => setRepeatSpeaking(false);
                  utterance.onerror = () => setRepeatSpeaking(false);
                  setRepeatSpeaking(true);
                  speechSynthesis.speak(utterance);
                }}
                style={{
                  flex: 1, padding: '12px 16px', fontSize: 15, border: 'none', borderRadius: 8,
                  background: repeatSpeaking ? 'linear-gradient(135deg, #ef4444, #dc2626)' : 'linear-gradient(135deg, #667eea, #764ba2)',
                  color: 'white', cursor: 'pointer', fontWeight: 700
                }}
              >
                {repeatSpeaking ? '⏹ Stop' : '🔊 Read Aloud'}
              </button>
              <button
                onClick={() => { setRepeatText(''); if (repeatSpeaking) { speechSynthesis.cancel(); setRepeatSpeaking(false); } }}
                style={{ padding: '12px 16px', fontSize: 15, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600 }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pane 1 Verse Modal */}
      {showPane1VerseModal && (() => {
        const effectiveBook = pane2Book || selectedBook;
        const effectiveChapter = pane2Chapter || selectedChapter;
        const bookAbbrevP1 = effectiveBook?.abbrev;
        let p1Verses = [];
        if (bibleData && bookAbbrevP1) {
          const bk = bibleData.find(b => b.abbrev === bookAbbrevP1);
          if (bk && bk.chapters[effectiveChapter - 1]) p1Verses = bk.chapters[effectiveChapter - 1];
        }
        const range = lastCopiedVerseRange;
        const topV = range ? range.topVerse : 1;
        const lastV = range ? range.lastVerse : p1Verses.length;
        const displayVerses = p1Verses.slice(topV - 1, lastV);
        const bookName = effectiveBook ? (effectiveBook.book || getBookName(effectiveBook.abbrev)) : '';
        const translationLabel = getTranslationShortName(selectedTranslation);
        const headerText = `${bookName} ${effectiveChapter}:${topV}${lastV > topV ? '-' + lastV : ''} (${translationLabel})`;
        const fullText = headerText + '\n\n' + displayVerses.map((v, i) => `${topV + i} ${v}`).join('\n');

        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) { if (pane1VerseSpeaking) { speechSynthesis.cancel(); setPane1VerseSpeaking(false); } setShowPane1VerseModal(false); } }}
          >
            <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '95%', maxWidth: 600, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', position: 'relative' }}>
              <button
                onClick={() => { if (pane1VerseSpeaking) { speechSynthesis.cancel(); setPane1VerseSpeaking(false); } setShowPane1VerseModal(false); }}
                style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 1, color: isDarkMode ? '#aaa' : '#666', fontSize: 20 }}
                title="Close"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <h3 style={{ margin: '0 0 16px', fontSize: '1.2em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>{headerText}</h3>

              {!range && (
                <p style={{ color: isDarkMode ? '#aaa' : '#888', textAlign: 'center', marginBottom: 12, fontSize: 13 }}>
                  No verses copied yet. Use the copy button on pane 2 first.
                </p>
              )}

              <div style={{
                flex: 1, overflowY: 'auto', padding: 14, fontSize: 15, lineHeight: 1.7,
                border: `2px solid ${isDarkMode ? '#444' : '#ddd'}`, borderRadius: 10,
                background: isDarkMode ? '#1a1a2a' : '#fafafa', color: isDarkMode ? '#e0e0e0' : '#333',
                fontFamily: 'Georgia, "Times New Roman", serif', minHeight: 150
              }}>
                {displayVerses.map((v, i) => (
                  <p key={i} style={{ margin: '4px 0' }}>
                    <span style={{ color: isDarkMode ? '#888' : '#999', fontSize: 12, marginRight: 6 }}>{topV + i}</span>
                    {v}
                  </p>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button
                  onClick={() => {
                    if (pane1VerseSpeaking) {
                      speechSynthesis.cancel();
                      setPane1VerseSpeaking(false);
                      return;
                    }
                    const text = displayVerses.join(' ').trim();
                    if (!text) return;
                    const utterance = new SpeechSynthesisUtterance(text);
                    utterance.onend = () => setPane1VerseSpeaking(false);
                    utterance.onerror = () => setPane1VerseSpeaking(false);
                    setPane1VerseSpeaking(true);
                    speechSynthesis.speak(utterance);
                  }}
                  style={{
                    flex: 1, padding: '12px 16px', fontSize: 15, border: 'none', borderRadius: 8,
                    background: pane1VerseSpeaking ? 'linear-gradient(135deg, #ef4444, #dc2626)' : 'linear-gradient(135deg, #06b6d4, #0891b2)',
                    color: 'white', cursor: 'pointer', fontWeight: 700
                  }}
                >
                  {pane1VerseSpeaking ? '⏹ Stop' : '🔊 Read Aloud'}
                </button>
                <button
                  onClick={() => { navigator.clipboard.writeText(fullText); }}
                  style={{ padding: '12px 16px', fontSize: 15, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600 }}
                >
                  📋 Copy
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Snippets Modal */}
      {showSnippetsModal && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowSnippetsModal(false); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '95%', maxWidth: 600, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', position: 'relative' }}>
            <button
              onClick={() => setShowSnippetsModal(false)}
              style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 1, color: isDarkMode ? '#aaa' : '#666', fontSize: 20 }}
              title="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <h3 style={{ margin: '0 0 16px', fontSize: '1.2em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>Snippets</h3>

            {/* Input area */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    setSnippetInput(clip);
                  } catch (e) { console.error('Clipboard read failed', e); }
                }}
                style={{ padding: '8px 14px', fontSize: 13, border: 'none', borderRadius: 8, background: isDarkMode ? '#2a2a3a' : '#eef2ff', color: isDarkMode ? '#a5b4fc' : '#4338ca', cursor: 'pointer', fontWeight: 600 }}
              >
                📋 Paste
              </button>
              <button
                onClick={() => {
                  const text = snippetInput.trim();
                  if (!text) return;
                  if (savedSnippets.some(s => s.text === text)) return;
                  const label = text.length > 60 ? text.slice(0, 60) + '...' : text;
                  setSavedSnippets(prev => [{ text, label, savedAt: Date.now() }, ...prev]);
                  setSnippetInput('');
                }}
                style={{ padding: '8px 14px', fontSize: 13, border: 'none', borderRadius: 8, background: 'linear-gradient(135deg, #667eea, #764ba2)', color: 'white', cursor: 'pointer', fontWeight: 700 }}
              >
                Save
              </button>
            </div>
            <textarea
              value={snippetInput}
              onChange={(e) => setSnippetInput(e.target.value)}
              placeholder="Type or paste text to save as a snippet..."
              style={{
                width: '100%', minHeight: 80, padding: 12, fontSize: 14, lineHeight: 1.6,
                border: `2px solid ${isDarkMode ? '#444' : '#ddd'}`, borderRadius: 10,
                background: isDarkMode ? '#1a1a2a' : '#fafafa', color: isDarkMode ? '#e0e0e0' : '#333',
                resize: 'vertical', fontFamily: 'Georgia, "Times New Roman", serif',
                outline: 'none', boxSizing: 'border-box'
              }}
            />

            {/* Saved snippets list */}
            {savedSnippets.length > 0 && (
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: isDarkMode ? '#aaa' : '#888' }}>{savedSnippets.length} saved snippet{savedSnippets.length !== 1 ? 's' : ''}</span>
                <button
                  onClick={() => setSavedSnippets([])}
                  style={{ padding: '4px 10px', fontSize: 12, border: 'none', borderRadius: 6, background: isDarkMode ? '#442222' : '#fee2e2', color: isDarkMode ? '#f87171' : '#dc2626', cursor: 'pointer', fontWeight: 600 }}
                >
                  Clear All
                </button>
              </div>
            )}
            <div style={{ marginTop: 8, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {savedSnippets.map((snippet, i) => (
                <div
                  key={snippet.savedAt}
                  onClick={() => {
                    navigator.clipboard.writeText(snippet.text).then(() => {
                      setSnippetCopiedIdx(i);
                      setTimeout(() => setSnippetCopiedIdx(null), 1200);
                    });
                  }}
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 14px', fontSize: 14,
                    border: `1px solid ${snippetCopiedIdx === i ? '#22c55e' : (isDarkMode ? '#444' : '#e0e0e0')}`,
                    borderRadius: 8, background: snippetCopiedIdx === i ? (isDarkMode ? '#1a2e1a' : '#f0fdf4') : (isDarkMode ? '#333' : '#fafbff'),
                    cursor: 'pointer', textAlign: 'left', transition: 'border-color 0.2s, background 0.2s'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, color: snippetCopiedIdx === i ? '#22c55e' : '#667eea', fontSize: 13 }}>
                      {snippetCopiedIdx === i ? 'Copied!' : snippet.label}
                    </span>
                    {snippet.text.length > 60 && snippetCopiedIdx !== i && (
                      <span style={{ display: 'block', fontSize: 12, color: isDarkMode ? '#aaa' : '#888', marginTop: 3, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {snippet.text.slice(0, 120)}{snippet.text.length > 120 ? '...' : ''}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); setSavedSnippets(prev => prev.filter((_, idx) => idx !== i)); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: isDarkMode ? '#888' : '#aaa', fontSize: 16, padding: '0 4px', lineHeight: 1, flexShrink: 0 }}
                    title="Delete snippet"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dropbox Highlights Modal */}
      {showDropboxModal && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowDropboxModal(false); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 500, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', position: 'relative' }}>
            <button
              onClick={() => setShowDropboxModal(false)}
              style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 1, color: isDarkMode ? '#aaa' : '#666', fontSize: 20 }}
              title="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.2em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>
              Dropbox Highlights
            </h3>
            {dropboxStatus && (
              <div style={{ fontSize: 12, color: isDarkMode ? '#aaa' : '#888', textAlign: 'center', marginBottom: 8 }}>{dropboxStatus}</div>
            )}

            {!dropboxAccessToken ? (
              <button
                onClick={handleDropboxSignIn}
                style={{ padding: '12px 24px', fontSize: 15, border: 'none', borderRadius: 8, background: '#0061fe', color: 'white', cursor: 'pointer', fontWeight: 600, width: '100%' }}
              >
                Sign In to Dropbox
              </button>
            ) : dropboxView === 'content' ? (
              <div style={{ flex: 1, overflow: 'auto' }}>
                <button
                  onClick={() => { setDropboxView('files'); setDropboxRefs([]); }}
                  style={{ marginBottom: 12, padding: '6px 14px', fontSize: 13, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, borderRadius: 6, background: isDarkMode ? '#333' : '#f5f5f5', color: isDarkMode ? '#ddd' : '#333', cursor: 'pointer' }}
                >
                  Back to Files
                </button>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {dropboxRefs.map((item, i) => (
                    <button
                      key={i}
                      onClick={() => { navigateToRefWithHighlight(item.ref); setShowDropboxModal(false); }}
                      style={{
                        display: 'block', width: '100%', padding: '10px 14px', fontSize: 14,
                        border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, borderRadius: 8,
                        background: isDarkMode ? '#333' : '#fafbff', cursor: 'pointer',
                        textAlign: 'left', color: isDarkMode ? '#e0e0e0' : '#333',
                        transition: 'background 0.15s'
                      }}
                    >
                      <span style={{ fontWeight: 600, color: '#667eea' }}>{item.ref}</span>
                      {item.description && (
                        <span style={{ display: 'block', fontSize: 12, color: isDarkMode ? '#aaa' : '#888', marginTop: 4 }}>
                          {item.description.length > 120 ? item.description.slice(0, 120) + '...' : item.description}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, overflow: 'auto' }}>
                {dropboxFolderPath && (
                  <button
                    onClick={() => {
                      const parent = dropboxFolderPath.substring(0, dropboxFolderPath.lastIndexOf('/')) || '';
                      loadDropboxFolder(parent);
                    }}
                    style={{ marginBottom: 8, padding: '6px 14px', fontSize: 13, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, borderRadius: 6, background: isDarkMode ? '#333' : '#f5f5f5', color: isDarkMode ? '#ddd' : '#333', cursor: 'pointer' }}
                  >
                    .. (Up)
                  </button>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {dropboxFiles.map((file, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        if (file.isFolder) {
                          loadDropboxFolder(file.path);
                        } else {
                          loadDropboxFile(file.path);
                        }
                      }}
                      style={{
                        display: 'block', width: '100%', padding: '10px 14px', fontSize: 14,
                        border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, borderRadius: 8,
                        background: isDarkMode ? '#333' : 'white', cursor: 'pointer',
                        textAlign: 'left', color: isDarkMode ? '#e0e0e0' : '#333',
                        transition: 'background 0.15s'
                      }}
                    >
                      {file.isFolder ? '📁 ' : '📄 '}{file.name}
                    </button>
                  ))}
                  {dropboxFiles.length === 0 && (
                    <div style={{ textAlign: 'center', color: isDarkMode ? '#888' : '#999', padding: 20, fontSize: 14 }}>
                      No files found. Click above to browse.
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              onClick={() => setShowDropboxModal(false)}
              style={{ marginTop: 16, width: '100%', padding: 12, fontSize: 15, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600 }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Notes Modal */}
      {showNotesModal && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowNotesModal(false); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 600, height: '75vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', position: 'relative' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
              <h3 style={{ margin: 0, fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333' }}>Notes — {notesLabel(currentNotesKey)}</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {notesStatus && (
                  <span style={{ fontSize: 12, color: notesStatus.includes('Error') ? '#e53e3e' : isDarkMode ? '#aaa' : '#888' }}>{notesStatus}</span>
                )}
                <button
                  onClick={() => setShowNotesModal(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: isDarkMode ? '#aaa' : '#666', fontSize: 20, padding: '0 4px', lineHeight: 1 }}
                  title="Close"
                >✕</button>
              </div>
            </div>

            {!dropboxAccessToken ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, flex: 1, justifyContent: 'center' }}>
                <p style={{ color: isDarkMode ? '#aaa' : '#666', fontSize: 14, textAlign: 'center', margin: 0 }}>Sign in to Dropbox to load and save your notes.</p>
                <button
                  onClick={handleDropboxSignIn}
                  style={{ padding: '10px 24px', fontSize: 14, border: 'none', borderRadius: 8, background: '#0061fe', color: 'white', cursor: 'pointer', fontWeight: 600 }}
                >
                  Sign In to Dropbox
                </button>
              </div>
            ) : (
              <>
                {/* Which note: this book, General, or any book that already has a note */}
                <select
                  value={notesKeyOverride || ''}
                  onChange={(e) => setNotesKeyOverride(e.target.value || null)}
                  style={{ marginBottom: 8, padding: '6px 8px', borderRadius: 8, fontSize: 13, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#333' : '#fff', color: isDarkMode ? '#e0e0e0' : '#333', flexShrink: 0 }}
                >
                  <option value="">{selectedBook ? `This book: ${getBookName(selectedBook.abbrev)}` : 'This book'}</option>
                  <option value="general">General</option>
                  {Object.keys(notesData.notes).filter(k => notesData.notes[k] && notesData.notes[k].text).sort().map(k => (
                    <option key={k} value={k}>{notesLabel(k)}</option>
                  ))}
                </select>
                <textarea
                  value={currentNote.text}
                  onChange={(e) => editNote(e.target.value)}
                  disabled={notesLoading}
                  placeholder={`Notes for ${notesLabel(currentNotesKey)}…`}
                  style={{
                    flex: 1, resize: 'none', border: `1px solid ${isDarkMode ? '#444' : '#ddd'}`,
                    borderRadius: 8, padding: '10px 12px', fontSize: notesFontSize, lineHeight: 1.6,
                    background: isDarkMode ? '#1e1e1e' : '#fafafa', color: isDarkMode ? '#e0e0e0' : '#222',
                    fontFamily: 'inherit', outline: 'none', marginBottom: 8, minHeight: 80,
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexShrink: 0, fontSize: 12, color: isDarkMode ? '#aaa' : '#777', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'monospace' }}>Dropbox: {NOTES_PATH}</span>
                  {notesTouchedRef.current.size > 0 && <span style={{ color: '#d97706', fontWeight: 700 }}>• unsaved</span>}
                  <button
                    onClick={() => changeNotesFontSize(-2)}
                    title="Smaller text"
                    style={{ marginLeft: 'auto', padding: '2px 8px', fontSize: 12, fontWeight: 700, borderRadius: 6, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: 'transparent', color: 'inherit', cursor: 'pointer' }}
                  >A−</button>
                  <button
                    onClick={() => changeNotesFontSize(2)}
                    title="Larger text"
                    style={{ padding: '2px 8px', fontSize: 12, fontWeight: 700, borderRadius: 6, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: 'transparent', color: 'inherit', cursor: 'pointer' }}
                  >A+</button>
                  <button
                    onClick={() => setNotesShowJson(v => !v)}
                    style={{ padding: '2px 8px', fontSize: 12, borderRadius: 6, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: notesShowJson ? (isDarkMode ? '#444' : '#e5e7eb') : 'transparent', color: 'inherit', cursor: 'pointer' }}
                  >{'{ }'} JSON</button>
                </div>
                {notesShowJson && (
                  <div style={{ marginBottom: 8, flexShrink: 0 }}>
                    <textarea
                      readOnly
                      value={notesJsonText}
                      onFocus={(e) => e.target.select()}
                      style={{ width: '100%', height: 130, boxSizing: 'border-box', resize: 'vertical', fontFamily: 'monospace', fontSize: 11, padding: 8, borderRadius: 8, border: `1px solid ${isDarkMode ? '#444' : '#ddd'}`, background: isDarkMode ? '#1e1e1e' : '#f5f5f5', color: isDarkMode ? '#d1d5db' : '#333' }}
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      <button onClick={copyNotesJson} style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#333' : '#f5f5f5', color: isDarkMode ? '#ddd' : '#333', cursor: 'pointer' }}>Copy JSON</button>
                      <button onClick={downloadNotesJson} style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#333' : '#f5f5f5', color: isDarkMode ? '#ddd' : '#333', cursor: 'pointer' }}>Download .json</button>
                    </div>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button
                    onClick={() => loadNotes()}
                    disabled={notesLoading || notesSaving}
                    style={{
                      flex: 1, padding: '10px 0', fontSize: 15, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`,
                      borderRadius: 8, background: isDarkMode ? '#333' : '#f5f5f5',
                      color: isDarkMode ? '#ddd' : '#333', cursor: notesLoading ? 'default' : 'pointer', fontWeight: 600,
                    }}
                  >
                    {notesLoading ? 'Loading…' : '↓ Load'}
                  </button>
                  <button
                    onClick={() => setNotesSaveConfirm(true)}
                    disabled={notesSaving || notesLoading}
                    style={{
                      flex: 2, padding: '10px 0', fontSize: 15, border: 'none', borderRadius: 8,
                      background: notesSaving ? (isDarkMode ? '#555' : '#ccc') : '#d97706',
                      color: 'white', cursor: notesSaving ? 'default' : 'pointer', fontWeight: 600,
                    }}
                  >
                    {notesSaving ? 'Saving…' : '↑ Save to Dropbox'}
                  </button>
                </div>

                {/* Save confirmation overlay */}
                {notesSaveConfirm && (
                  <div style={{
                    position: 'absolute', inset: 0, borderRadius: 16,
                    background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10,
                  }}>
                    <div style={{
                      background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 12, padding: '24px 28px',
                      boxShadow: '0 8px 32px rgba(0,0,0,0.4)', textAlign: 'center', maxWidth: 280,
                    }}>
                      <p style={{ margin: '0 0 18px', fontSize: 15, color: isDarkMode ? '#e0e0e0' : '#333', lineHeight: 1.5 }}>
                        Save to <strong>notes.json</strong> on Dropbox? Only the notes you edited here are changed.
                      </p>
                      <div style={{ display: 'flex', gap: 10 }}>
                        <button
                          onClick={() => setNotesSaveConfirm(false)}
                          style={{ flex: 1, padding: '9px 0', fontSize: 14, borderRadius: 8, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#333' : '#f5f5f5', color: isDarkMode ? '#ddd' : '#333', cursor: 'pointer', fontWeight: 600 }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => { setNotesSaveConfirm(false); saveNotes(); }}
                          style={{ flex: 1, padding: '9px 0', fontSize: 14, borderRadius: 8, border: 'none', background: '#d97706', color: 'white', cursor: 'pointer', fontWeight: 600 }}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Fill-in-the-Blank Quiz Modal */}
      {showQuizModal && fitbData && selectedBook && (() => {
        const bookName = selectedBook.book || getBookName(selectedBook.abbrev);
        const fitbBook = fitbData.find(b => b.abbrev === selectedBook.abbrev);
        const fitbChapter = fitbBook && fitbBook.chapters[selectedChapter - 1];
        if (!fitbChapter) return (
          <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowQuizModal(false); }}>
            <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 600, boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <p style={{ color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>No quiz data for {bookName} {selectedChapter}</p>
              <button onClick={() => setShowQuizModal(false)} style={{ marginTop: 12, width: '100%', padding: 10, fontSize: 14, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600 }}>Close</button>
            </div>
          </div>
        );
        const { verses, answers } = fitbChapter;
        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowQuizModal(false); }}
          >
            <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 700, height: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 12px', flexShrink: 0 }}>
                <button
                  onClick={() => setQuizFontSize(prev => Math.max(10, prev - 2))}
                  style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
                  title="Decrease font size"
                >−</button>
                <h3 style={{ margin: 0, fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>
                  {bookName} {selectedChapter} — Fill in the Blanks
                </h3>
                <button
                  onClick={() => setQuizFontSize(prev => Math.min(28, prev + 2))}
                  style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
                  title="Increase font size"
                >+</button>
              </div>

              {/* Blanked verses - click blanks to reveal answers */}
              <div style={{ flex: 1, overflowY: 'auto', border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, borderRadius: 8, padding: 12, marginBottom: 12, background: isDarkMode ? '#1e1e1e' : '#fafafa' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                  <button
                    onClick={() => {
                      const totalBlanks = verses.reduce((count, v) => count + (v.match(/________/g) || []).length, 0);
                      const allRevealed = Object.keys(fitbRevealed).length === totalBlanks && Object.values(fitbRevealed).every(v => v);
                      if (allRevealed) {
                        setFitbRevealed({});
                      } else {
                        const all = {};
                        let blankIdx = 0;
                        verses.forEach((v) => {
                          const blanks = v.match(/________/g) || [];
                          blanks.forEach(() => { all[blankIdx] = true; blankIdx++; });
                        });
                        setFitbRevealed(all);
                      }
                    }}
                    style={{ fontSize: 12, padding: '3px 10px', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, background: isDarkMode ? '#166534' : '#bbf7d0', color: isDarkMode ? '#bbf7d0' : '#166534' }}
                  >
                    {(() => { const totalBlanks = verses.reduce((count, v) => count + (v.match(/________/g) || []).length, 0); return Object.keys(fitbRevealed).length === totalBlanks && Object.values(fitbRevealed).every(v => v) ? 'Hide All' : 'Reveal All'; })()}
                  </button>
                </div>
                {(() => {
                  let globalBlankIdx = 0;
                  return verses.map((v, i) => (
                    <p key={i} style={{ margin: '0 0 8px', fontSize: quizFontSize, lineHeight: 1.6, color: isDarkMode ? '#d0d0d0' : '#333' }}>
                      <span style={{ fontWeight: 700, color: isDarkMode ? '#f9a8d4' : '#be185d', marginRight: 6, fontSize: quizFontSize - 2 }}>{i + 1}</span>
                      {v.split(/(________)/g).map((part, j) => {
                        if (part === '________') {
                          const bIdx = globalBlankIdx++;
                          const isRevealed = fitbRevealed[bIdx];
                          const answerWord = answers.flat()[bIdx] || '';
                          return (
                            <span
                              key={j}
                              onClick={() => {
                                setFitbRevealed(prev => {
                                  if (prev[bIdx]) return { ...prev, [bIdx]: false };
                                  setTimeout(() => setFitbRevealed(p => ({ ...p, [bIdx]: false })), 1500);
                                  return { ...prev, [bIdx]: true };
                                });
                              }}
                              style={{
                                display: 'inline-block',
                                borderBottom: `2px solid ${isDarkMode ? '#f9a8d4' : '#be185d'}`,
                                minWidth: 60,
                                textAlign: 'center',
                                margin: '0 2px',
                                padding: '0 4px',
                                cursor: 'pointer',
                                color: isRevealed ? (isDarkMode ? '#86efac' : '#166534') : 'transparent',
                                fontWeight: isRevealed ? 600 : 400,
                                userSelect: isRevealed ? 'auto' : 'none',
                                transition: 'color 0.2s',
                                background: isRevealed ? (isDarkMode ? 'rgba(134,239,172,0.1)' : 'rgba(22,101,52,0.05)') : 'transparent',
                                borderRadius: 3,
                              }}
                            >
                              {answerWord || '________'}
                            </span>
                          );
                        }
                        return <span key={j}>{part}</span>;
                      })}
                    </p>
                  ));
                })()}
              </div>

              <button
                onClick={() => setShowQuizModal(false)}
                style={{ marginTop: 12, width: '100%', padding: 10, fontSize: 14, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600, flexShrink: 0 }}
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}

      {/* Buckets Modal */}
      {showBucketsModal && (() => {
        const LINES_PER_BUCKET = 4;
        // Get pane 2 verses
        const p2Book = pane2Book || selectedBook;
        const p2Chapter = pane2Chapter || selectedChapter;
        const p2BookName = p2Book ? (p2Book.book || getBookName(p2Book.abbrev)) : '';
        let p2Verses = [];
        if (nltPsalmsData && p2Book && p2Book.abbrev === 'ps') {
          const nltBook = nltPsalmsData.find(b => b.abbrev === 'ps');
          if (nltBook && nltBook.chapters[p2Chapter - 1]) p2Verses = nltBook.chapters[p2Chapter - 1];
        }
        if (!p2Verses.length && rightPaneBibleData && p2Book) {
          const rpBook = rightPaneBibleData.find(b => b.abbrev === p2Book.abbrev);
          if (rpBook && rpBook.chapters[p2Chapter - 1]) {
            p2Verses = rpBook.chapters[p2Chapter - 1];
          }
        }
        if (!p2Verses.length && bibleData && p2Book) {
          const bk = bibleData.find(b => b.abbrev === p2Book.abbrev);
          if (bk && bk.chapters[p2Chapter - 1]) {
            p2Verses = bk.chapters[p2Chapter - 1];
          }
        }
        // Build buckets
        const buckets = [];
        for (let i = 0; i < p2Verses.length; i += LINES_PER_BUCKET) {
          buckets.push(p2Verses.slice(i, i + LINES_PER_BUCKET));
        }
        const clampedBucketIndex = Math.min(bucketIndex, buckets.length - 1);
        if (clampedBucketIndex !== bucketIndex) setBucketIndex(clampedBucketIndex);
        const currentBucket = buckets[clampedBucketIndex] || [];
        const maxHalfLines = currentBucket.length * 2;

        const splitLineInHalf = (text) => {
          const mid = Math.ceil(text.length / 2);
          let splitPoint = mid;
          for (let i = mid; i < text.length && i < mid + 20; i++) {
            if (text[i] === ' ') { splitPoint = i; break; }
          }
          return [text.substring(0, splitPoint).trim(), text.substring(splitPoint).trim()];
        };

        // Build display
        let halfLinesShown = 0;
        const displayLines = [];
        for (let i = 0; i < currentBucket.length && halfLinesShown < bucketSlider; i++) {
          const verse = currentBucket[i];
          const verseNum = clampedBucketIndex * LINES_PER_BUCKET + i + 1;
          const text = typeof verse === 'string' ? verse : (verse.text || verse.verse || String(verse));
          const [firstHalf, secondHalf] = splitLineInHalf(text);
          const parts = [];
          if (halfLinesShown < bucketSlider) {
            parts.push(firstHalf);
            halfLinesShown++;
          }
          if (halfLinesShown < bucketSlider && secondHalf) {
            parts.push(' ' + secondHalf);
            halfLinesShown++;
          }
          displayLines.push({ verseNum, text: parts.join('') });
        }

        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowBucketsModal(false); }}
          >
            <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 700, height: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              {/* Header with slider nav and font controls */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 12px', flexShrink: 0 }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    onClick={() => setBucketSlider(prev => Math.max(0, prev - 1))}
                    style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
                    title="Reveal less"
                  >◀</button>
                  <button
                    onClick={() => setBucketSlider(prev => Math.min(maxHalfLines, prev + 1))}
                    style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
                    title="Reveal more"
                  >▶</button>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>
                  {p2BookName} {p2Chapter} — Buckets
                </h3>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    onClick={() => setBucketFontSize(prev => Math.max(10, prev - 2))}
                    style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
                    title="Decrease font size"
                  >−</button>
                  <button
                    onClick={() => setBucketFontSize(prev => Math.min(28, prev + 2))}
                    style={{ width: 32, height: 32, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333' }}
                    title="Increase font size"
                  >+</button>
                </div>
              </div>

              {/* Bucket selector */}
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
                <div style={{ flex: 1, display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: 4, color: isDarkMode ? '#aaa' : '#666', fontWeight: 600, fontSize: 12 }}>Bucket:</label>
                    <select
                      value={bucketIndex}
                      onChange={(e) => { setBucketIndex(parseInt(e.target.value)); setBucketSlider(1); }}
                      style={{ width: '100%', padding: 8, border: `2px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, borderRadius: 8, fontSize: 14, background: isDarkMode ? '#1e1e1e' : 'white', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer' }}
                    >
                      {buckets.map((bucket, idx) => {
                        const firstV = idx * LINES_PER_BUCKET + 1;
                        const lastV = idx * LINES_PER_BUCKET + bucket.length;
                        return <option key={idx} value={idx}>Bucket {idx + 1}: Verses {firstV}–{lastV}</option>;
                      })}
                    </select>
                  </div>
                  <button
                    onClick={() => {
                      const lines = currentBucket.map((verse, i) => {
                        const verseNum = clampedBucketIndex * LINES_PER_BUCKET + i + 1;
                        const text = typeof verse === 'string' ? verse : (verse.text || verse.verse || String(verse));
                        return `${verseNum} ${text}`;
                      });
                      navigator.clipboard.writeText(lines.join('\n'));
                    }}
                    style={{ height: 38, padding: '0 10px', fontSize: 16, border: 'none', borderRadius: 8, cursor: 'pointer', background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', whiteSpace: 'nowrap' }}
                    title="Copy bucket verses to clipboard"
                  >📋</button>
                </div>
                <div style={{ flex: 2 }}>
                  <label style={{ display: 'block', marginBottom: 4, color: isDarkMode ? '#aaa' : '#666', fontWeight: 600, fontSize: 12 }}>
                    Progress: {bucketSlider === 0 ? 'Hidden' : `${Math.floor(bucketSlider / 2)}${bucketSlider % 2 === 1 ? '.5' : ''} / ${currentBucket.length} lines`}
                  </label>
                  <input
                    key={clampedBucketIndex}
                    type="range"
                    min="0"
                    max={maxHalfLines}
                    step="1"
                    value={bucketSlider}
                    onChange={(e) => setBucketSlider(parseInt(e.target.value))}
                    style={{ width: '100%', cursor: 'pointer' }}
                    autoFocus
                  />
                </div>
              </div>

              <div style={{ marginBottom: 8, fontSize: 11, color: isDarkMode ? '#888' : '#999', textAlign: 'center' }}>
                Space = next bucket &nbsp;|&nbsp; Shift+Space = previous bucket
              </div>

              {/* Content display */}
              <div style={{ flex: 1, overflowY: 'auto', border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, borderRadius: 8, padding: 12, marginBottom: 12, background: isDarkMode ? '#1e1e1e' : '#fafafa' }}>
                {displayLines.map((line, i) => (
                  <p key={i} style={{ margin: '0 0 8px', fontSize: bucketFontSize, lineHeight: 1.8, color: isDarkMode ? '#d0d0d0' : '#333' }}>
                    <span style={{ display: 'inline-block', color: isDarkMode ? '#a78bfa' : '#667eea', fontWeight: 600, marginRight: 8 }}>{line.verseNum}</span>
                    {line.text}
                  </p>
                ))}
              </div>

              <button
                onClick={() => setShowBucketsModal(false)}
                style={{ width: '100%', padding: 10, fontSize: 14, border: 'none', borderRadius: 8, background: isDarkMode ? '#444' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer', fontWeight: 600, flexShrink: 0 }}
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}

      {/* Cursive Writing Modal */}
      {showCursiveModal && (() => {
        const LINES_PER_BUCKET = 1;
        const p2Book = pane2Book || selectedBook;
        const p2Chapter = pane2Chapter || selectedChapter;
        const p2BookName = p2Book ? (p2Book.book || getBookName(p2Book.abbrev)) : '';
        let p2Verses = [];
        if (nltPsalmsData && p2Book && p2Book.abbrev === 'ps') {
          const nltBook = nltPsalmsData.find(b => b.abbrev === 'ps');
          if (nltBook && nltBook.chapters[p2Chapter - 1]) p2Verses = nltBook.chapters[p2Chapter - 1];
        }
        if (!p2Verses.length && rightPaneBibleData && p2Book) {
          const rpBook = rightPaneBibleData.find(b => b.abbrev === p2Book.abbrev);
          if (rpBook && rpBook.chapters[p2Chapter - 1]) {
            p2Verses = rpBook.chapters[p2Chapter - 1];
          }
        }
        if (!p2Verses.length && bibleData && p2Book) {
          const bk = bibleData.find(b => b.abbrev === p2Book.abbrev);
          if (bk && bk.chapters[p2Chapter - 1]) {
            p2Verses = bk.chapters[p2Chapter - 1];
          }
        }
        const isClipboardMode = Array.isArray(cursiveClipboardBuckets) && cursiveClipboardBuckets.length > 0;
        let buckets = [];
        let bucketLabels = [];
        if (isClipboardMode) {
          buckets = cursiveClipboardBuckets;
          bucketLabels = buckets.map((t, idx) => {
            const preview = t.slice(0, 32).replace(/\s+/g, ' ').trim();
            return `${idx + 1}. ${preview}${t.length > 32 ? '…' : ''} (${t.length} ch)`;
          });
        } else {
          const verseBuckets = [];
          for (let i = 0; i < p2Verses.length; i += LINES_PER_BUCKET) {
            verseBuckets.push(p2Verses.slice(i, i + LINES_PER_BUCKET));
          }
          buckets = verseBuckets.map((bucket, idx) => bucket.map((verse, i) => {
            const verseNum = idx * LINES_PER_BUCKET + i + 1;
            const text = typeof verse === 'string' ? verse : (verse.text || verse.verse || String(verse));
            return `${verseNum}. ${text}`;
          }).join(' '));
          bucketLabels = verseBuckets.map((bucket, idx) => {
            const firstV = idx * LINES_PER_BUCKET + 1;
            const lastV = idx * LINES_PER_BUCKET + bucket.length;
            return `${idx + 1}. Verses ${firstV}–${lastV}`;
          });
        }
        const clampedIdx = Math.min(cursiveBucketIndex, Math.max(-1, buckets.length - 1));
        if (clampedIdx !== cursiveBucketIndex) setCursiveBucketIndex(clampedIdx);
        const bucketText = buckets[clampedIdx] || '';

        const baseFadeMs = [700, 500, 350, 220, 120][cursiveSpeed - 1];
        const baseDelayMs = [600, 420, 280, 170, 90][cursiveSpeed - 1];
        const fadeMs = cursiveSlow ? Math.round(baseFadeMs * 1.8) : baseFadeMs;
        const delayMs = cursiveSlow ? Math.round(baseDelayMs * 1.8) : baseDelayMs;

        const cleanMarkdown = (text) => {
          let t = text;
          t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');   // [text](url) → text
          t = t.replace(/^#{1,6}\s+/gm, '');                 // ## headings
          t = t.replace(/\*\*\*(.+?)\*\*\*/g, '$1');         // ***bold italic***
          t = t.replace(/\*\*(.+?)\*\*/g, '$1');              // **bold**
          t = t.replace(/__(.+?)__/g, '$1');                  // __bold__
          t = t.replace(/\*(.+?)\*/g, '$1');                  // *italic*
          t = t.replace(/_(.+?)_/g, '$1');                    // _italic_
          t = t.replace(/`([^`]+)`/g, '$1');                  // `inline code`
          t = t.replace(/^>\s?/gm, '');                       // > blockquotes
          t = t.replace(/^[-*]{3,}\s*$/gm, '');               // --- / *** hr
          t = t.replace(/^\|.*\|$/gm, '');                    // | table rows |
          t = t.replace(/^[-|:\s]+$/gm, '');                  // table separator lines
          t = t.replace(/^[-*+]\s+/gm, '');                   // - list items
          t = t.replace(/^\d+\.\s+/gm, '');                   // 1. ordered list items
          t = t.replace(/\n{3,}/g, '\n\n');                   // collapse blank lines
          return t.trim();
        };

        const doPaste = async () => {
          try {
            const raw = await navigator.clipboard.readText();
            const cleaned = cleanMarkdown(raw || '');
            const clean = cleaned.replace(/\s+/g, ' ').trim();
            if (!clean) { alert('Clipboard is empty.'); return; }

            let out;
            // Check for @-marker sections (e.g. @1, @2, @A sample draft)
            const hasAtMarkers = /(?:^|\n)\s*@\S/.test(cleaned);
            if (hasAtMarkers) {
              // Split on lines starting with @ — keep the @ prefix in each bucket
              out = cleaned.split(/\n(?=\s*@\S)/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
            } else {
              out = [];
              const MAX = 500;
              let i = 0;
              while (i < clean.length) {
                if (clean.length - i <= MAX) { out.push(clean.slice(i).trim()); break; }
                let end = i + MAX;
                const slice = clean.slice(i, end);
                const sentEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
                if (sentEnd > MAX / 2) {
                  end = i + sentEnd + 1;
                } else {
                  const sp = clean.lastIndexOf(' ', end);
                  if (sp > i + MAX / 2) end = sp;
                }
                out.push(clean.slice(i, end).trim());
                i = end;
              }
            }
            setCursiveClipboardBuckets(out);
            setCursiveBucketIndex(-1);
            if (window._cursiveTimer) { clearTimeout(window._cursiveTimer); window._cursiveTimer = null; }

            const outputText = document.querySelector('.cursive-output-text');
            const outputScroll = document.querySelector('.cursive-output-scroll');
            if (outputText) outputText.innerHTML = '';
            if (outputScroll) outputScroll.scrollTop = 0;
          } catch (err) {
            alert('Could not read clipboard: ' + (err?.message || err));
          }
        };

        const goToBucket = (newIdx) => {
          if (newIdx < -1 || newIdx >= buckets.length) return;
          setCursiveBucketIndex(newIdx);
          if (window._cursiveTimer) { clearTimeout(window._cursiveTimer); window._cursiveTimer = null; }
          const outputText = document.querySelector('.cursive-output-text');
          const outputScroll = document.querySelector('.cursive-output-scroll');
          if (outputText) outputText.innerHTML = '';
          if (outputScroll) outputScroll.scrollTop = 0;
          if (newIdx === -1) {
            // Show book & chapter title on the "0" landing page
            if (outputText) {
              outputText.innerHTML = `<span style="font-size:1.6em">${p2BookName} ${p2Chapter}</span>`;
            }
            return;
          }
          setTimeout(() => {
            const writeBtn = document.querySelector('.cursive-write-btn');
            if (writeBtn) writeBtn.click();
          }, 500);
        };
        cursiveGoToBucketRef.current = goToBucket;
        cursiveBucketIndexRef.current = clampedIdx;

        return (
          <div
            style={{ position: 'fixed', top: 0, right: 0, width: '50%', height: '100%', zIndex: 10000, display: 'flex', flexDirection: 'column' }}
          >
            <div
              style={{
                background: '#f5f0e8',
                backgroundImage: 'repeating-linear-gradient(transparent, transparent 31px, #c9b99a 31px, #c9b99a 32px)',
                borderRadius: 0, padding: 24, width: '100%', height: '100%',
                display: 'flex', flexDirection: 'column',
                boxShadow: '-4px 0 20px rgba(0,0,0,0.3)',
                position: 'relative'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Hidden next-chapter button for programmatic triggering */}
              <button
                data-cursive-next="true"
                onClick={() => {
                  const activeBook = p2Book;
                  const activeChapter = p2Chapter;
                  if (!activeBook) return;
                  const maxChapters = activeBook.chapters ? activeBook.chapters.length : 999;
                  let nextBook = activeBook;
                  let nextChap = activeChapter + 1;
                  if (nextChap > maxChapters) {
                    const idx = bibleData.findIndex(b => b.abbrev === activeBook.abbrev);
                    if (idx === -1 || idx >= bibleData.length - 1) return;
                    nextBook = bibleData[idx + 1];
                    nextChap = 1;
                  }
                  if (nextBook.abbrev !== activeBook.abbrev) setSelectedBook(nextBook);
                  handleChapterSelect(nextChap, true);
                  setCursiveClipboardBuckets(null);
                  setCursiveBucketIndex(0);
                  if (window._cursiveTimer) { clearTimeout(window._cursiveTimer); window._cursiveTimer = null; }
                  const outputText = document.querySelector('.cursive-output-text');
                  const outputScroll = document.querySelector('.cursive-output-scroll');
                  if (outputText) outputText.innerHTML = '';
                  if (outputScroll) outputScroll.scrollTop = 0;
                  setTimeout(() => {
                    const writeBtn = document.querySelector('.cursive-write-btn');
                    if (writeBtn) writeBtn.click();
                  }, 800);
                }}
                style={{ display: 'none' }}
              >
                Next chapter
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <h2 style={{ fontFamily: "'Alex Brush', cursive", fontSize: '2.2rem', color: '#8b4513', textAlign: 'center', margin: 0, letterSpacing: '0.02em', flex: 1 }}>
                  {`${p2BookName} ${p2Chapter}`}
                </h2>
                <button
                  onClick={() => setShowCursiveModal(false)}
                  style={{ background: 'none', border: 'none', fontSize: 24, color: '#8b4513', cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}
                >&times;</button>
              </div>
              <p style={{ fontSize: '0.82rem', fontStyle: 'italic', color: '#c8956c', letterSpacing: '0.12em', textAlign: 'center', margin: '0 0 12px' }}>
                animate your verses in ink
              </p>

              <style>{`.cursive-output-scroll::-webkit-scrollbar { display: none; }`}</style>
              {/* Output area */}
              <div style={{ position: 'relative', flex: 1, marginBottom: 12, borderBottom: '1.5px solid #c9b99a', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 48, background: 'linear-gradient(to bottom, #f5f0e8, transparent)', pointerEvents: 'none', zIndex: 2 }} />
                <div
                  className="cursive-output-scroll"
                  style={{ height: '100%', overflowY: 'auto', padding: '48px 1.2rem 1rem', scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' }}
                >
                  <div
                    className="cursive-output-text"
                    style={{ fontFamily: "'Alex Brush', cursive", fontSize: cursiveSize, lineHeight: 1.25, color: '#1a1209', wordBreak: 'break-word' }}
                  />
                </div>
              </div>

              {/* Controls - simplified */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
                {/* Bucket dropdown */}
                <select
                  value={clampedIdx}
                  onChange={(e) => goToBucket(parseInt(e.target.value))}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #c9b99a', background: '#8b4513', color: '#f5f0e8', fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 14, fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {buckets.map((_, idx) => (
                    <option key={idx} value={idx}>
                      {`Verses ${idx * LINES_PER_BUCKET + 1}–${Math.min((idx + 1) * LINES_PER_BUCKET, p2Verses.length)}  (${idx + 1} / ${buckets.length})`}
                    </option>
                  ))}
                </select>

                {/* Font size + Auto + Next buttons */}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
                  <button
                    onClick={() => { const v = Math.max(28, cursiveSize - 4); setCursiveSize(v); localStorage.setItem('cursive-size', v); }}
                    style={{ padding: '8px 12px', borderRadius: 6, border: 'none', background: '#c9b99a', color: '#1a1209', fontSize: '1rem', fontWeight: 'bold', cursor: 'pointer', lineHeight: 1 }}
                    title="Decrease font size"
                  >
                    A-
                  </button>
                  <button
                    onClick={() => { const v = Math.min(80, cursiveSize + 4); setCursiveSize(v); localStorage.setItem('cursive-size', v); }}
                    style={{ padding: '8px 12px', borderRadius: 6, border: 'none', background: '#c9b99a', color: '#1a1209', fontSize: '1rem', fontWeight: 'bold', cursor: 'pointer', lineHeight: 1 }}
                    title="Increase font size"
                  >
                    A+
                  </button>
                  <button
                    onClick={() => { const v = !cursiveSlow; setCursiveSlow(v); localStorage.setItem('cursive-slow', v); }}
                    style={{ padding: '8px 12px', borderRadius: 6, border: 'none', background: cursiveSlow ? '#e65100' : '#ccc', color: cursiveSlow ? '#fff' : '#666', fontSize: '0.85rem', fontWeight: 'bold', cursor: 'pointer', lineHeight: 1 }}
                    title="Toggle slower animation speed (1.8x slower)"
                  >
                    Slow
                  </button>
                  <button
                    onClick={() => { const v = !cursiveAuto; setCursiveAuto(v); localStorage.setItem('cursive-auto', v); }}
                    style={{ padding: '8px 12px', borderRadius: 6, border: 'none', background: cursiveAuto ? '#4caf50' : '#ccc', color: cursiveAuto ? '#fff' : '#666', fontSize: '0.85rem', fontWeight: 'bold', cursor: 'pointer', lineHeight: 1 }}
                    title="Auto-advance to next bucket when animation finishes"
                  >
                    Auto
                  </button>
                  <label title="Repeat current bucket animation instead of advancing" style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', color: '#8b4513' }}>
                    <input
                      type="checkbox"
                      checked={cursiveRepeat}
                      onChange={(e) => { setCursiveRepeat(e.target.checked); localStorage.setItem('cursive-repeat', e.target.checked); }}
                      style={{ accentColor: '#8b4513', width: 16, height: 16, cursor: 'pointer' }}
                    />
                    Repeat
                  </label>
                  <button
                    onClick={() => {
                      if (clampedIdx > 0) {
                        goToBucket(clampedIdx - 1);
                      }
                    }}
                    disabled={clampedIdx <= 0}
                    style={{ flex: 1, maxWidth: 200, padding: '10px 16px', borderRadius: 6, border: 'none', background: clampedIdx > 0 ? '#8b4513' : '#ccc', color: '#f5f0e8', fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: '1rem', fontWeight: 'bold', letterSpacing: '0.1em', cursor: clampedIdx > 0 ? 'pointer' : 'default' }}
                  >
                    Prev
                  </button>
                  <button
                    onClick={() => {
                      if (clampedIdx < buckets.length - 1) {
                        goToBucket(clampedIdx + 1);
                      }
                    }}
                    disabled={clampedIdx >= buckets.length - 1}
                    style={{ flex: 1, maxWidth: 200, padding: '10px 16px', borderRadius: 6, border: 'none', background: clampedIdx < buckets.length - 1 ? '#8b4513' : '#ccc', color: '#f5f0e8', fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: '1rem', fontWeight: 'bold', letterSpacing: '0.1em', cursor: clampedIdx < buckets.length - 1 ? 'pointer' : 'default' }}
                  >
                    Next
                  </button>
                  <button
                    onClick={() => {
                      const nextChapBtn = document.querySelector('[data-cursive-next="true"]');
                      if (nextChapBtn) nextChapBtn.click();
                    }}
                    style={{ flex: 1, maxWidth: 200, padding: '10px 16px', borderRadius: 6, border: 'none', background: '#4caf50', color: '#fff', fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: '1rem', fontWeight: 'bold', letterSpacing: '0.1em', cursor: 'pointer' }}
                  >
                    Next &gt;
                  </button>
                </div>
              </div>

              {/* Hidden Write button for programmatic triggering */}
              <button
                className="cursive-write-btn"
                onClick={() => {
                  const outputText = document.querySelector('.cursive-output-text');
                  const outputScroll = document.querySelector('.cursive-output-scroll');
                  if (!outputText || !bucketText.trim()) return;

                  if (window._cursiveTimer) { clearTimeout(window._cursiveTimer); window._cursiveTimer = null; }

                  outputText.innerHTML = '';
                  if (outputScroll) outputScroll.scrollTop = 0;

                  outputText.style.fontSize = cursiveSize + 'px';
                  const syllabifyWord = (w) => {
                    if (!cursiveSyllables || !hyphRef.current) return w;
                    const m = w.match(/^(\W*)(.*?)(\W*)$/);
                    if (!m) return w;
                    const [, lead, core, trail] = m;
                    if (!core) return w;
                    return lead + hyphRef.current.hyphenate(core).join('\u00B7') + trail;
                  };
                  const words = bucketText.split(/\s+/).filter(Boolean);
                  const revealCount = Math.floor(words.length * cursiveReveal / 100);
                  const spans = words.map((word, i) => {
                    const sp = document.createElement('span');
                    sp.style.cssText = i < revealCount
                      ? `display:inline;opacity:1`
                      : `display:inline;opacity:0;transition:opacity ${fadeMs}ms ease`;
                    const display = syllabifyWord(word);
                    sp.textContent = i < words.length - 1 ? display + ' ' : display;
                    outputText.appendChild(sp);
                    return sp;
                  });

                  if (revealCount >= words.length) return;

                  if (revealCount >= words.length && cursiveAutoRef.current) {
                    // Fully revealed and auto mode — advance after a short pause
                    window._cursiveTimer = setTimeout(() => {
                      window._cursiveTimer = null;
                      const ref = cursiveGoToBucketRef.current;
                      const idx = cursiveBucketIndexRef.current;
                      if (ref) {
                        if (idx < buckets.length - 1) { ref(idx + 1); }
                        else { const btn = document.querySelector('[data-cursive-next="true"]'); if (btn) btn.click(); }
                      }
                    }, 1500);
                    return;
                  }

                  let i = revealCount;
                  function next() {
                    if (i >= spans.length) {
                      window._cursiveTimer = null;
                      // Auto-advance or repeat when animation finishes
                      if (cursiveAutoRef.current) {
                        window._cursiveTimer = setTimeout(() => {
                          window._cursiveTimer = null;
                          if (cursiveRepeatRef.current) {
                            const writeBtn = document.querySelector('.cursive-write-btn');
                            if (writeBtn) writeBtn.click();
                          } else {
                            const ref = cursiveGoToBucketRef.current;
                            const idx = cursiveBucketIndexRef.current;
                            if (ref) {
                              if (idx < buckets.length - 1) { ref(idx + 1); }
                              else { const btn = document.querySelector('[data-cursive-next="true"]'); if (btn) btn.click(); }
                            }
                          }
                        }, 1500);
                      }
                      return;
                    }
                    spans[i].style.opacity = '1';
                    if (outputScroll) {
                      const nearBottom = outputScroll.scrollHeight - outputScroll.scrollTop - outputScroll.clientHeight < 80;
                      if (nearBottom) outputScroll.scrollTop = outputScroll.scrollHeight;
                    }
                    i++;
                    window._cursiveTimer = setTimeout(next, delayMs);
                  }
                  next();
                }}
                style={{ display: 'none' }}
              >
                Write
              </button>
            </div>
          </div>
        );
      })()}

      {/* Words Noun Pairs Modal */}
      {showWordsModal && (() => {
        const wBook = pane2Book || selectedBook;
        const wChapter = pane2Chapter || selectedChapter;
        const wBookName = wBook ? (wBook.book || getBookName(wBook.abbrev)) : '';

        let wVerses = [];
        if (rightPaneBibleData && wBook) {
          const rpBook = rightPaneBibleData.find(b => b.abbrev === wBook.abbrev);
          if (rpBook && rpBook.chapters[wChapter - 1]) wVerses = rpBook.chapters[wChapter - 1];
        }
        if (!wVerses.length && bibleData && wBook) {
          const bk = bibleData.find(b => b.abbrev === wBook.abbrev);
          if (bk && bk.chapters[wChapter - 1]) wVerses = bk.chapters[wChapter - 1];
        }

        // Get total chapters for dropdown
        let totalChapters = 0;
        if (rightPaneBibleData && wBook) {
          const rpBook = rightPaneBibleData.find(b => b.abbrev === wBook.abbrev);
          if (rpBook) totalChapters = rpBook.chapters.length;
        }
        if (!totalChapters && bibleData && wBook) {
          const bk = bibleData.find(b => b.abbrev === wBook.abbrev);
          if (bk) totalChapters = bk.chapters.length;
        }

        return (
          <WordsModal
            verses={wVerses}
            bookName={wBookName}
            chapter={wChapter}
            totalChapters={totalChapters}
            bookAbbrev={wBook ? wBook.abbrev : ''}
            rightPaneBibleData={rightPaneBibleData}
            bibleData={bibleData}
            onClose={() => setShowWordsModal(false)}
          />
        );
      })()}

      {/* Recite Reveal Modal */}
      {showQuiz2Modal && (() => {
        const q2Book = pane2Book || selectedBook;
        const q2Chapter = pane2Chapter || selectedChapter;
        const q2BookName = q2Book ? (q2Book.book || getBookName(q2Book.abbrev)) : '';

        // Use exactly what pane 2 is showing — no special-casing
        let q2Verses = [];
        if (rightPaneBibleData && q2Book) {
          const rpBook = rightPaneBibleData.find(b => b.abbrev === q2Book.abbrev);
          if (rpBook && rpBook.chapters[q2Chapter - 1]) q2Verses = rpBook.chapters[q2Chapter - 1];
        }
        if (!q2Verses.length && bibleData && q2Book) {
          const bk = bibleData.find(b => b.abbrev === q2Book.abbrev);
          if (bk && bk.chapters[q2Chapter - 1]) q2Verses = bk.chapters[q2Chapter - 1];
        }

        // Build all verse entries for the entire chapter
        const verseEntries = q2Verses.map((verse, i) => ({
          num: i + 1,
          text: typeof verse === 'string' ? verse : (verse.text || verse.verse || String(verse))
        }));

        const syllabifyWord = (w) => {
          if (!hyphRef.current) return w;
          const m = w.match(/^(\W*)(.*?)(\W*)$/);
          if (!m) return w;
          const [, lead, core, trail] = m;
          if (!core) return w;
          return lead + hyphRef.current.hyphenate(core).join('\u00B7') + trail;
        };

        // Build flat word list with verse boundaries
        const allWords = [];
        const verseBoundaries = []; // index into allWords where each verse starts
        for (const entry of verseEntries) {
          verseBoundaries.push(allWords.length);
          const words = entry.text.split(/\s+/).filter(Boolean);
          for (const w of words) allWords.push({ word: w, verseNum: entry.num });
        }
        const totalWords = allWords.length;
        const clampedReveal = Math.min(quiz2RevealCount, totalWords);

        // navVerseIdx: for swipe/keyboard/button-highlight navigation (>= so boundary advances correctly)
        let navVerseIdx = 0;
        for (let vi = verseBoundaries.length - 1; vi >= 0; vi--) {
          if (clampedReveal >= verseBoundaries[vi]) { navVerseIdx = vi; break; }
        }
        // sliderVerseIdx: which verse the slider controls — set explicitly by swipe/button click
        // so slider always shows 0 when arriving at a new verse, with no cascade risk
        const sliderVerseIdx = (forceSliderVerse !== null && forceSliderVerse < verseBoundaries.length)
          ? forceSliderVerse
          : navVerseIdx;
        const activeStart = verseBoundaries[sliderVerseIdx] ?? 0;
        const activeEnd = sliderVerseIdx + 1 < verseBoundaries.length ? verseBoundaries[sliderVerseIdx + 1] : totalWords;
        const activeWordCount = activeEnd - activeStart;
        const activeProgress = Math.max(0, Math.min(clampedReveal - activeStart, activeWordCount));

        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.55)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowQuiz2Modal(false); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { e.preventDefault(); setQuiz2RevealCount(c => Math.min(c + 1, totalWords)); }
              else if (e.key === 'ArrowLeft') { e.preventDefault(); setQuiz2RevealCount(c => Math.max(c - 1, 0)); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); const next = navVerseIdx + 1; if (next < verseBoundaries.length) { setQuiz2RevealCount(verseBoundaries[next]); setForceSliderVerse(next); } const scrollEl = e.currentTarget.querySelector('[data-recite-scroll]'); if (scrollEl) { const activeP = scrollEl.querySelectorAll('p')[next < verseBoundaries.length ? next : navVerseIdx]; if (activeP) activeP.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
              else if (e.key === 'ArrowUp') { e.preventDefault(); const prev = navVerseIdx - 1; if (prev >= 0) { setQuiz2RevealCount(verseBoundaries[prev]); setForceSliderVerse(prev); } else { setQuiz2RevealCount(0); setForceSliderVerse(0); } const scrollEl = e.currentTarget.querySelector('[data-recite-scroll]'); if (scrollEl) { if (prev <= 0) { scrollEl.scrollTop = 0; } else { const activeP = scrollEl.querySelectorAll('p')[prev]; if (activeP) activeP.scrollIntoView({ block: 'center', behavior: 'smooth' }); } } }
              else if (e.key === 'Enter') { e.preventDefault(); setQuiz2RevealCount(activeStart); }
              else if (e.key === ' ') { e.preventDefault(); setQuiz2RevealCount(activeEnd); setForceSliderVerse(sliderVerseIdx); }
            }}
            tabIndex={0}
            ref={(el) => { if (el) el.focus(); }}
          >
            <div
              style={{ background: isDarkMode ? '#2a2a2a' : isSepiaMode ? '#f4ecd8' : '#fff', borderRadius: 16, padding: 24, width: '92%', maxWidth: 700, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.4)', position: 'relative' }}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                if (e.target.closest('input[type="range"]')) return; // don't swipe when touching slider
                reciteTouchStartX.current = e.touches[0].clientX;
                reciteTouchStartY.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                const startX = reciteTouchStartX.current;
                const startY = reciteTouchStartY.current;
                if (startX == null) return;
                const dx = e.changedTouches[0].clientX - startX;
                const dy = e.changedTouches[0].clientY - startY;
                reciteTouchStartX.current = null;
                reciteTouchStartY.current = null;
                if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50) {
                  if (sliderActiveRef.current) return; // block swipe if slider was recently used
                  const scrollEl = e.currentTarget.querySelector('[data-recite-scroll]');
                  if (dx > 0) {
                    // Swipe right → next verse, slider resets to 0
                    const next = navVerseIdx + 1;
                    if (next < verseBoundaries.length) { setQuiz2RevealCount(verseBoundaries[next]); setForceSliderVerse(next); if (scrollEl) { const p = scrollEl.querySelectorAll('p')[next]; if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
                  } else {
                    // Swipe left → prev verse, slider resets to 0
                    const prev = navVerseIdx - 1;
                    if (prev >= 0) { setQuiz2RevealCount(verseBoundaries[prev]); setForceSliderVerse(prev); if (scrollEl) { const p = scrollEl.querySelectorAll('p')[prev]; if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
                    else { setQuiz2RevealCount(0); setForceSliderVerse(0); if (scrollEl) scrollEl.scrollTop = 0; }
                  }
                }
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                {/* Font size group — top left */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    onClick={() => setQuiz2FontSize(prev => Math.max(10, prev - 2))}
                    style={{ width: 30, height: 30, fontSize: 16, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#333' }}
                    title="Decrease font size"
                  >−</button>
                  <button
                    onClick={() => setQuiz2FontSize(prev => Math.min(28, prev + 2))}
                    style={{ width: 30, height: 30, fontSize: 16, fontWeight: 700, border: 'none', borderRadius: 6, cursor: 'pointer', background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#333' }}
                    title="Increase font size"
                  >+</button>
                </div>

                {/* Title — center */}
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#1a1a1a', textAlign: 'center', flex: 1, padding: '0 8px' }}>
                  Recite — {q2BookName} {q2Chapter}
                </h2>

                {/* Verse nav arrows — top right */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, marginRight: 36 }}>
                  <button
                    onClick={() => {
                      const prev = navVerseIdx - 1;
                      if (prev >= 0) { setQuiz2RevealCount(verseBoundaries[prev]); setForceSliderVerse(prev); const scrollEl = document.querySelector('[data-recite-scroll]'); if (scrollEl) { const p = scrollEl.querySelectorAll('p')[prev]; if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
                      else { setQuiz2RevealCount(0); setForceSliderVerse(0); const scrollEl = document.querySelector('[data-recite-scroll]'); if (scrollEl) scrollEl.scrollTop = 0; }
                    }}
                    style={{ width: 30, height: 22, fontSize: 14, fontWeight: 700, border: 'none', borderRadius: 4, cursor: 'pointer', background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e0e0e0', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#333' }}
                    title="Previous verse"
                  >↑</button>
                  <button
                    onClick={() => {
                      const next = navVerseIdx + 1;
                      if (next < verseBoundaries.length) { setQuiz2RevealCount(verseBoundaries[next]); setForceSliderVerse(next); const scrollEl = document.querySelector('[data-recite-scroll]'); if (scrollEl) { const p = scrollEl.querySelectorAll('p')[next]; if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
                    }}
                    style={{ width: 30, height: 22, fontSize: 14, fontWeight: 700, border: 'none', borderRadius: 4, cursor: 'pointer', background: isDarkMode ? '#be185d' : '#be185d', color: '#fff' }}
                    title="Next verse"
                  >↓</button>
                </div>
              </div>

              {/* Verse number jump buttons */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                {verseEntries.map((entry, vi) => {
                  const startIdx = verseBoundaries[vi];
                  const endIdx = vi + 1 < verseBoundaries.length ? verseBoundaries[vi + 1] : totalWords;
                  const isFullyRevealed = clampedReveal >= endIdx;
                  const isActive = vi === navVerseIdx && clampedReveal < endIdx;
                  const isPartial = clampedReveal > startIdx && clampedReveal < endIdx;
                  return (
                    <button
                      key={entry.num}
                      onClick={() => { setQuiz2RevealCount(startIdx); setForceSliderVerse(vi); }}
                      onKeyDown={(e) => { if (e.key === ' ') e.preventDefault(); }}
                      style={{
                        padding: '2px 6px', fontSize: '0.7rem', fontWeight: 600, borderRadius: 4, cursor: 'pointer',
                        border: isActive ? '2px solid #be185d' : `1px solid ${isDarkMode ? '#555' : isSepiaMode ? '#c4b99a' : '#ccc'}`,
                        background: isFullyRevealed ? '#be185d' : isPartial ? (isDarkMode ? '#4a2030' : isSepiaMode ? '#e8dcc0' : '#fce7f3') : (isDarkMode ? '#333' : isSepiaMode ? '#ece3cc' : '#f5f5f5'),
                        color: isFullyRevealed ? '#fff' : (isDarkMode ? '#ccc' : isSepiaMode ? '#5a5a5a' : '#555')
                      }}
                      title={`Jump to verse ${entry.num}`}
                    >
                      {entry.num}
                    </button>
                  );
                })}
              </div>

              {/* Verses display */}
              <div data-recite-scroll style={{ overflowY: 'auto', flex: 1, lineHeight: 1.8, fontSize: quiz2FontSize, touchAction: 'pan-y' }}>
                {verseEntries.map((entry, vi) => {
                  const startIdx = verseBoundaries[vi];
                  const words = entry.text.split(/\s+/).filter(Boolean);
                  return (
                    <p key={entry.num} style={{ margin: '0 0 10px', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#4a4a3a' : '#333' }}>
                      <span style={{ fontWeight: 700, color: isDarkMode ? '#aaa' : isSepiaMode ? '#8a7a5a' : '#888', fontSize: quiz2FontSize - 2, marginRight: 6 }}>{entry.num}</span>
                      {words.map((word, wi) => {
                        const globalIdx = startIdx + wi;
                        const revealed = globalIdx < clampedReveal;
                        return (
                          <span key={wi}>
                            {revealed
                              ? <span style={{ color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#4a4a3a' : '#333' }}>{syllabifyWord(word)}</span>
                              : <span style={{ color: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#ddd', letterSpacing: '0.05em' }}>{'_'.repeat(word.length)}</span>
                            }
                            {wi < words.length - 1 ? ' ' : ''}
                          </span>
                        );
                      })}
                    </p>
                  );
                })}
              </div>

              {/* Slider + Read button — full width flex row */}
              <div style={{ marginTop: 8, padding: '0 2px', display: 'flex', flexDirection: sliderAlign === 'right' ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
                {/* Slider half */}
                <div style={{ width: '50%' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: isDarkMode ? '#ccc' : isSepiaMode ? '#6a6a5a' : '#555', marginBottom: 4 }}>
                    Verse {verseEntries[sliderVerseIdx]?.num}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {/* 3-step segmented bar: 0 | half | full */}
                    {(() => {
                      // Find natural break (comma/period/semicolon/colon) nearest to midpoint
                      const verseWords = (verseEntries[sliderVerseIdx]?.text || '').split(/\s+/).filter(Boolean);
                      const mid = Math.round(activeWordCount / 2);
                      let halfWords = mid;
                      // Search outward from midpoint for a word ending in punctuation
                      for (let offset = 0; offset < mid; offset++) {
                        for (const idx of [mid - 1 - offset, mid + offset]) {
                          if (idx >= 0 && idx < verseWords.length && /[,.;:]$/.test(verseWords[idx])) {
                            halfWords = idx + 1; // reveal up to and including the punctuated word
                            offset = mid; // break outer loop
                            break;
                          }
                        }
                      }
                      const steps = [
                        { label: '0', value: 0 },
                        { label: `${halfWords}`, value: halfWords },
                        { label: `${activeWordCount}`, value: activeWordCount },
                      ];
                      // Determine active step index
                      const activeStep = activeProgress === 0 ? 0 : activeProgress >= activeWordCount ? 2 : 1;
                      const segBg = isDarkMode ? '#333' : isSepiaMode ? '#d4c9a8' : '#e0e0e0';
                      const segActiveBg = '#be185d';
                      const segText = isDarkMode ? '#ccc' : isSepiaMode ? '#5a5a5a' : '#555';
                      const segActiveText = '#fff';
                      return (
                        <div style={{ display: 'flex', flex: 1, height: 34, borderRadius: 6, overflow: 'hidden', border: `1px solid ${isDarkMode ? '#555' : isSepiaMode ? '#c4b99a' : '#ccc'}` }}>
                          {steps.map((step, i) => (
                            <button
                              key={i}
                              onClick={() => {
                                setQuiz2RevealCount(activeStart + step.value);
                                setForceSliderVerse(sliderVerseIdx);
                                sliderActiveRef.current = true;
                                if (sliderActiveTimerRef.current) clearTimeout(sliderActiveTimerRef.current);
                                sliderActiveTimerRef.current = setTimeout(() => { sliderActiveRef.current = false; }, 2000);
                              }}
                              style={{
                                flex: 1,
                                border: 'none',
                                borderRight: i < 2 ? `1px solid ${isDarkMode ? '#555' : isSepiaMode ? '#c4b99a' : '#ccc'}` : 'none',
                                background: i <= activeStep ? segActiveBg : segBg,
                                color: i <= activeStep ? segActiveText : segText,
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >{step.value}/{activeWordCount}</button>
                          ))}
                        </div>
                      );
                    })()}
                    <button
                      onClick={() => setSliderAlign(a => a === 'left' ? 'right' : 'left')}
                      style={{ fontSize: '0.65rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, border: `1px solid ${isDarkMode ? '#555' : isSepiaMode ? '#c4b99a' : '#ccc'}`, background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e0e0e0', color: isDarkMode ? '#ccc' : isSepiaMode ? '#5a5a5a' : '#555', cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >{sliderAlign === 'left' ? 'L' : 'R'}</button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: isDarkMode ? '#888' : isSepiaMode ? '#8a7a5a' : '#999', marginTop: 2 }}>
                    <span>{activeProgress} / {activeWordCount} words</span>
                    <span>{activeWordCount > 0 ? Math.round((activeProgress / activeWordCount) * 100) : 0}%</span>
                  </div>
                  <div style={{ textAlign: 'center', fontSize: '0.65rem', color: isDarkMode ? '#666' : isSepiaMode ? '#a09a8a' : '#bbb', marginTop: 6 }}>
                    swipe right to inc verse · left to dec · enter to reset slider · spacebar to fill
                  </div>
                </div>
                {/* Read button — fills the other 50% */}
                <div style={{ width: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <button
                    onClick={async () => {
                      if (reciteTtsPlaying) {
                        if (reciteTtsAudioRef.current) { reciteTtsAudioRef.current.pause(); reciteTtsAudioRef.current = null; }
                        window.speechSynthesis.cancel();
                        setReciteTtsPlaying(false);
                        return;
                      }
                      let readIdx = sliderVerseIdx;
                      let cleanText;
                      if (activeProgress === 0 && sliderVerseIdx > 0) {
                        // Slider at 0: read the full previous verse
                        readIdx = sliderVerseIdx - 1;
                        const verseText = verseEntries[readIdx]?.text;
                        if (!verseText) return;
                        cleanText = verseText.replace(/\{[^}]*\}/g, '').trim();
                      } else {
                        // Slider not at 0: read only the revealed words
                        const verseText = verseEntries[readIdx]?.text;
                        if (!verseText) return;
                        const words = verseText.replace(/\{[^}]*\}/g, '').trim().split(/\s+/).filter(Boolean);
                        cleanText = words.slice(0, activeProgress).join(' ');
                        if (!cleanText) return;
                      }
                      const provider = localStorage.getItem('TTS_PROVIDER') || 'openai';

                      if (provider === 'browser') {
                        // Browser built-in speech synthesis
                        setReciteTtsPlaying(true);
                        const utter = new SpeechSynthesisUtterance(cleanText);
                        utter.onend = () => setReciteTtsPlaying(false);
                        utter.onerror = () => setReciteTtsPlaying(false);
                        window.speechSynthesis.speak(utter);
                      } else {
                        // OpenAI TTS
                        const apiKey = (localStorage.getItem('OPENAI_API_KEY') || '').trim();
                        if (!apiKey) {
                          // Fallback to browser built-in speechSynthesis (macOS/iOS system voice)
                          setReciteTtsPlaying(true);
                          const utter = new SpeechSynthesisUtterance(cleanText);
                          utter.onend = () => setReciteTtsPlaying(false);
                          utter.onerror = () => setReciteTtsPlaying(false);
                          window.speechSynthesis.speak(utter);
                          return;
                        }
                        setReciteTtsPlaying(true);
                        try {
                          const resp = await fetch('https://api.openai.com/v1/audio/speech', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
                            body: JSON.stringify({ model: 'tts-1', input: cleanText, voice: 'onyx', speed: 1.0 })
                          });
                          if (!resp.ok) { console.error('OpenAI TTS error', resp.status); setReciteTtsPlaying(false); return; }
                          const blob = await resp.blob();
                          const url = URL.createObjectURL(blob);
                          const audio = new Audio(url);
                          reciteTtsAudioRef.current = audio;
                          audio.onended = () => { URL.revokeObjectURL(url); reciteTtsAudioRef.current = null; setReciteTtsPlaying(false); };
                          audio.onerror = () => { URL.revokeObjectURL(url); reciteTtsAudioRef.current = null; setReciteTtsPlaying(false); };
                          audio.play();
                        } catch (e) { console.error('Recite TTS error', e); setReciteTtsPlaying(false); }
                      }
                    }}
                    style={{ fontSize: '1.1rem', fontWeight: 700, padding: '14px 24px', borderRadius: 8, border: 'none', background: reciteTtsPlaying ? '#dc2626' : '#be185d', color: '#fff', cursor: 'pointer', width: '80%', maxWidth: 180 }}
                    title={reciteTtsPlaying ? 'Stop reading' : (activeProgress === 0 && sliderVerseIdx > 0 ? `Read verse ${verseEntries[sliderVerseIdx - 1]?.num}` : `Read verse ${verseEntries[sliderVerseIdx]?.num}`)}
                  >{reciteTtsPlaying ? '■ Stop' : activeProgress === 0 && sliderVerseIdx > 0 ? `🔊 v${verseEntries[sliderVerseIdx - 1]?.num}` : `🔊 v${verseEntries[sliderVerseIdx]?.num} ${activeProgress}/${activeWordCount}`}</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Breathe Modal */}
      {showBreatheModal && (() => {
        const closeBreathe = () => {
          if (window._breatheInterval) { clearInterval(window._breatheInterval); window._breatheInterval = null; }
          if (window._breatheAudioCtx) { window._breatheAudioCtx.close().catch(() => {}); window._breatheAudioCtx = null; }
          setShowBreatheModal(false);
        };

        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.85)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) closeBreathe(); }}
          >
            <div
              style={{
                background: '#0a0a0f',
                borderRadius: 12, width: '92%', maxWidth: 500, height: '80vh',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 48, position: 'relative', overflow: 'hidden',
                boxShadow: '0 20px 60px rgba(0,0,0,0.5)'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Ambient glow */}
              <div style={{ position: 'absolute', width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(100,120,160,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

              <button
                onClick={closeBreathe}
                style={{ position: 'absolute', top: 12, right: 16, background: 'none', border: 'none', fontSize: 24, color: '#6b7a8d', cursor: 'pointer', lineHeight: 1, zIndex: 2 }}
              >&times;</button>

              <h2 style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontStyle: 'italic', fontSize: '1.1rem', color: '#6b7a8d', letterSpacing: '0.15em', textTransform: 'lowercase', zIndex: 1 }}>breathe</h2>

              <div
                className="breathe-timer"
                style={{ fontSize: 'clamp(4rem, 18vw, 7rem)', fontFamily: "'DM Mono', monospace", fontWeight: 300, letterSpacing: '0.05em', color: '#c8d4e8', fontVariantNumeric: 'tabular-nums', textShadow: '0 0 60px rgba(150,180,220,0.15)', zIndex: 1, opacity: 0, transition: 'opacity 1.2s ease, color 2s ease' }}
              >
                00:00
              </div>

              <div
                className="breathe-label"
                style={{ fontSize: '0.7rem', letterSpacing: '0.25em', textTransform: 'uppercase', color: '#4a5568', height: '1rem', zIndex: 1, opacity: 0, transition: 'color 2s ease, opacity 1s ease' }}
              />

              <button
                className="breathe-start-btn"
                onClick={() => {
                  const timerEl = document.querySelector('.breathe-timer');
                  const labelEl = document.querySelector('.breathe-label');
                  const startBtn = document.querySelector('.breathe-start-btn');
                  if (!timerEl) return;

                  if (window._breatheInterval) { clearInterval(window._breatheInterval); window._breatheInterval = null; }

                  // Thud sound using Web Audio API — create context once on user click
                  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                  audioCtx.resume();
                  const playThud = () => {
                    try {
                      const osc = audioCtx.createOscillator();
                      const gain = audioCtx.createGain();
                      osc.type = 'sine';
                      osc.frequency.setValueAtTime(150, audioCtx.currentTime);
                      osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.15);
                      gain.gain.setValueAtTime(1.0, audioCtx.currentTime);
                      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
                      osc.connect(gain);
                      gain.connect(audioCtx.destination);
                      osc.start(audioCtx.currentTime);
                      osc.stop(audioCtx.currentTime + 0.3);
                    } catch (e) { /* ignore audio errors */ }
                  };
                  window._breatheAudioCtx = audioCtx;

                  let seconds = 0;
                  timerEl.textContent = '00:00';
                  timerEl.style.opacity = '1';
                  timerEl.style.color = '#c8d4e8';
                  labelEl.style.opacity = '1';
                  labelEl.textContent = 'breathe in';
                  labelEl.style.color = '#7a9ab8';
                  startBtn.disabled = true;
                  startBtn.style.opacity = '0.2';

                  window._breatheInterval = setInterval(() => {
                    seconds++;
                    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
                    const s = (seconds % 60).toString().padStart(2, '0');
                    timerEl.textContent = `${m}:${s}`;

                    if (seconds % 5 === 0) playThud();

                    const cycle = Math.floor(seconds / 5) % 2;
                    if (cycle === 0) {
                      labelEl.textContent = 'breathe in';
                      labelEl.style.color = '#7a9ab8';
                    } else {
                      labelEl.textContent = 'breathe out';
                      labelEl.style.color = '#8b7a9a';
                    }

                    if (seconds >= 300) {
                      clearInterval(window._breatheInterval);
                      window._breatheInterval = null;
                      labelEl.textContent = '';
                      labelEl.style.opacity = '0';
                      timerEl.style.opacity = '0';
                      timerEl.style.transition = 'opacity 3s ease';
                      setTimeout(() => {
                        timerEl.style.transition = 'opacity 1.2s ease, color 2s ease';
                        timerEl.textContent = '00:00';
                        timerEl.style.opacity = '0';
                        startBtn.disabled = false;
                        startBtn.style.opacity = '1';
                      }, 3000);
                    }
                  }, 1000);
                }}
                style={{
                  background: 'none', border: '1px solid #2a3040', color: '#6b7a8d',
                  fontFamily: "'DM Mono', monospace", fontSize: '0.75rem', letterSpacing: '0.2em',
                  textTransform: 'uppercase', padding: '14px 36px', borderRadius: 2, cursor: 'pointer',
                  transition: 'all 0.3s ease', zIndex: 1
                }}
              >
                start
              </button>
            </div>
          </div>
        );
      })()}

      {/* Study Questions - now rendered inline in pane 2 (see above) */}


      {/* Hidden audio element for Story Time chapter playback */}
      <audio
        ref={storytimeAudioRef}
        preload="none"
        onPlay={() => setIsStorytimeAudioPlaying(true)}
        onPause={() => setIsStorytimeAudioPlaying(false)}
        onEnded={() => setIsStorytimeAudioPlaying(false)}
        style={{ display: 'none' }}
      />
      {/* Hidden audio element for Rhyme chapter playback */}
      <audio
        ref={rhymeAudioRef}
        preload="none"
        loop={rhymeRepeat}
        onPlay={() => setIsRhymeAudioPlaying(true)}
        onPause={() => setIsRhymeAudioPlaying(false)}
        onTimeUpdate={(e) => setRhymeCurrentTime(e.target.currentTime)}
        onLoadedMetadata={(e) => { setRhymeDuration(e.target.duration); setRhymeCurrentTime(e.target.currentTime); }}
        onEnded={() => {
          if (rhymeRepeat) return;
          if (rhymeAutoPlay) {
            const book = pane2Book || selectedBook;
            const chapter = pane2Chapter || selectedChapter;
            if (book && chapter < book.chapters.length) {
              const nextChapter = chapter + 1;
              const nextUrl = getRhymeAudioUrl(book.abbrev, nextChapter);
              if (nextUrl) {
                rhymeAutoAdvancingRef.current = true;
                handleChapterSelect(nextChapter);
                setTimeout(() => {
                  const audio = rhymeAudioRef.current;
                  if (audio) {
                    audio.src = nextUrl;
                    audio.play().catch(err => console.warn('Rhyme auto-play failed:', err));
                  }
                }, 300);
                return;
              }
            }
          }
          setIsRhymeAudioPlaying(false);
        }}
        style={{ display: 'none' }}
      />

      {/* Rhyme Audio Modal */}
      {showRhymeModal && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowRhymeModal(false); }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setShowRhymeModal(false); } }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : isSepiaMode ? '#f4ecd8' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 400, boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#333' }}>
                Rhyme Audio
              </h3>
              <button
                onClick={() => setShowRhymeModal(false)}
                style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: isDarkMode ? '#aaa' : '#888', padding: '0 4px' }}
              >×</button>
            </div>

            {/* Book & Chapter selectors */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, color: isDarkMode ? '#aaa' : isSepiaMode ? '#7a6a4a' : '#666' }}>Book</label>
                <select
                  value={rhymeModalBook}
                  onChange={(e) => { setRhymeModalBook(e.target.value); setRhymeModalChapter(1); }}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 8, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#333' : isSepiaMode ? '#efe6d0' : '#fff', color: isDarkMode ? '#e0e0e0' : '#333', fontSize: 14 }}
                >
                  <option value="ps">Psalms</option>
                  <option value="prv">Proverbs</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, color: isDarkMode ? '#aaa' : isSepiaMode ? '#7a6a4a' : '#666' }}>Chapter</label>
                <select
                  value={rhymeModalChapter}
                  onChange={(e) => setRhymeModalChapter(Number(e.target.value))}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 8, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#333' : isSepiaMode ? '#efe6d0' : '#fff', color: isDarkMode ? '#e0e0e0' : '#333', fontSize: 14 }}
                >
                  {Array.from({ length: rhymeModalBook === 'ps' ? 150 : 31 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>{i + 1}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Play button */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <button
                onClick={() => {
                  const url = getRhymeAudioUrl(rhymeModalBook, rhymeModalChapter);
                  if (!url) return;
                  const audio = rhymeAudioRef.current;
                  if (!audio) return;
                  if (audio.src === url || audio.src.endsWith(new URL(url).pathname)) {
                    // Same track — toggle play/pause without resetting
                    if (!audio.paused) {
                      audio.pause();
                    } else {
                      audio.play().catch(err => console.warn('Rhyme audio play failed:', err));
                    }
                  } else {
                    audio.src = url;
                    audio.play().catch(err => console.warn('Rhyme audio play failed:', err));
                  }
                }}
                style={{ padding: '8px 24px', borderRadius: 8, border: 'none', background: '#ec4899', color: 'white', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
              >
                {isRhymeAudioPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                onClick={() => {
                  handleBookSelect(rhymeModalBook);
                  setTimeout(() => handleChapterSelect(rhymeModalChapter), 100);
                }}
                style={{ padding: '8px 24px', borderRadius: 8, border: 'none', background: isDarkMode ? '#555' : '#6b7280', color: 'white', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
              >
                Go
              </button>
            </div>

            {/* Seek slider */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: isDarkMode ? '#aaa' : isSepiaMode ? '#7a6a4a' : '#666', marginBottom: 2 }}>
                <span>{(() => { const m = Math.floor(rhymeCurrentTime / 60); const s = Math.floor(rhymeCurrentTime % 60); return `${m}:${s.toString().padStart(2, '0')}`; })()}</span>
                <span>{(() => { const m = Math.floor(rhymeDuration / 60); const s = Math.floor(rhymeDuration % 60); return rhymeDuration > 0 ? `${m}:${s.toString().padStart(2, '0')}` : '--:--'; })()}</span>
              </div>
              <input
                type="range"
                min="0"
                max={rhymeDuration || 100}
                step="1"
                value={rhymeCurrentTime}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  if (rhymeAudioRef.current) {
                    rhymeAudioRef.current.currentTime = t;
                    setRhymeCurrentTime(t);
                  }
                }}
                style={{ width: '100%', accentColor: '#ec4899' }}
              />
            </div>

            {/* Audio controls */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, marginBottom: 4, color: isDarkMode ? '#aaa' : isSepiaMode ? '#7a6a4a' : '#666' }}>Volume</label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                defaultValue={rhymeAudioRef.current ? rhymeAudioRef.current.volume : 1}
                onChange={(e) => { if (rhymeAudioRef.current) rhymeAudioRef.current.volume = Number(e.target.value); }}
                style={{ width: '100%', accentColor: '#ec4899' }}
              />
            </div>

            {/* Repeat toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13, color: isDarkMode ? '#ccc' : isSepiaMode ? '#6a5a3a' : '#555' }}>Repeat</span>
              <label className="inline-flex items-center cursor-pointer">
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={rhymeRepeat}
                    onChange={() => setRhymeRepeat(prev => !prev)}
                    className="sr-only"
                  />
                  <div className={`w-9 h-5 rounded-full transition-colors ${rhymeRepeat ? 'bg-pink-500' : 'bg-gray-300'}`}></div>
                  <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${rhymeRepeat ? 'translate-x-4' : ''}`}></div>
                </div>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Story Time Modal - removed, now combined with Search modal below */}

      {/* Story Time unavailable modal */}
      {storytimeUnavailableMsg && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={(e) => { if (e.target === e.currentTarget) setStorytimeUnavailableMsg(null); }}
        >
          <div style={{ background: isDarkMode ? '#2a2a2a' : isSepiaMode ? '#f4ecd8' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 420, boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#333' }}>
              Story Time unavailable
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.95em', color: isDarkMode ? '#d0d0d0' : isSepiaMode ? '#6a6a5a' : '#444' }}>
              {storytimeUnavailableMsg}
            </p>
            <p style={{ margin: '0 0 6px', fontSize: '0.85em', color: isDarkMode ? '#aaa' : isSepiaMode ? '#8a7a5a' : '#666' }}>
              Currently available for:
            </p>
            <ul style={{ margin: '0 0 16px 18px', padding: 0, fontSize: '0.9em', color: isDarkMode ? '#d0d0d0' : isSepiaMode ? '#5a5a5a' : '#333', lineHeight: 1.5 }}>
              <li>Genesis – 2 Chronicles</li>
              <li>Job</li>
              <li>Psalms</li>
              <li>Isaiah</li>
              <li>Ezekiel</li>
              <li>Daniel</li>
              <li>Zechariah</li>
            </ul>
            <button
              onClick={() => setStorytimeUnavailableMsg(null)}
              style={{ padding: '8px 16px', background: isDarkMode ? '#555' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: '0.9em', color: isDarkMode ? '#e0e0e0' : isSepiaMode ? '#5a5a5a' : '#333' }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Hymn Recommendations Modal (Psalms and Luke) */}
      {showHymnModal && (() => {
        const chapterKey = String(selectedChapter);
        const isLuke = selectedBook && selectedBook.abbrev === 'lk';
        const isPsalm = selectedBook && selectedBook.abbrev === 'ps';
        const hasHymns = isLuke || isPsalm;
        const hymnSource = isLuke ? lukeHymnsData : psalmHymnsData;
        const hymns = hasHymns ? ((hymnSource && hymnSource[chapterKey]) || []) : [];
        const bookLabel = isLuke ? `Luke ${selectedChapter}` : isPsalm ? `Psalm ${selectedChapter}` : (selectedBook ? selectedBook.name || selectedBook.abbrev : '');
        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowHymnModal(false); }}
          >
            <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: '90%', maxWidth: 500, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <h3 style={{ margin: '0 0 4px', fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>
                {hasHymns ? `Recommended Hymns for ${bookLabel}` : 'Hymn Recommendations'}
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: '0.8em', color: isDarkMode ? '#999' : '#888', textAlign: 'center' }}>
                From the 1955 Hymnary
              </p>
              <div style={{ overflowY: 'auto', flex: 1 }}>
                {!hasHymns ? (
                  <p style={{ textAlign: 'center', color: isDarkMode ? '#999' : '#666', padding: 20 }}>
                    Hymn recommendations are currently only available for Psalms and Luke.
                  </p>
                ) : hymns.length === 0 ? (
                  <p style={{ textAlign: 'center', color: isDarkMode ? '#999' : '#666', padding: 20 }}>
                    No hymn recommendations found for {bookLabel}.
                  </p>
                ) : (
                  hymns.map((h, idx) => (
                    <div key={idx} style={{
                      padding: '12px 14px',
                      marginBottom: 10,
                      borderRadius: 10,
                      background: isDarkMode ? '#383838' : '#fef2f2',
                      border: isDarkMode ? '1px solid #555' : '1px solid #fecaca'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontWeight: 'bold', color: isDarkMode ? '#f9a8a8' : '#be123c', fontSize: '0.95em' }}>
                          {h.hymn_number}
                        </span>
                        <a
                          href={`https://www.google.com/search?q=${encodeURIComponent(h.first_line + ' hymn')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: '0.78em', color: isDarkMode ? '#93c5fd' : '#2563eb', textDecoration: 'underline', cursor: 'pointer' }}
                        >
                          Search
                        </a>
                        <a
                          href={`https://search-niv.netlify.app/?q=${encodeURIComponent(h.first_line)}&v=hymns`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: '0.78em', color: isDarkMode ? '#86efac' : '#15803d', textDecoration: 'underline', cursor: 'pointer' }}
                        >
                          Similar
                        </a>
                      </div>
                      <div style={{ fontSize: '0.95em', color: isDarkMode ? '#e0e0e0' : '#333', marginBottom: 6, fontStyle: 'italic' }}>
                        "{h.first_line}"
                      </div>
                      <div style={{ fontSize: '0.82em', color: isDarkMode ? '#bbb' : '#666', lineHeight: 1.4 }}>
                        {h.reason}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <button
                onClick={() => setShowHymnModal(false)}
                style={{
                  marginTop: 16, width: '100%', padding: '10px 0', borderRadius: 10,
                  background: isDarkMode ? '#555' : '#e5e7eb', border: 'none', cursor: 'pointer',
                  fontSize: '0.9em', color: isDarkMode ? '#e0e0e0' : '#333'
                }}
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}

      {/* Story Modal */}
      {showSearchModal && (() => {
        const storyChapterLabel = selectedBook ? (abbrevToBookName[(pane2Book || selectedBook).abbrev] || (pane2Book || selectedBook).abbrev) + ' ' + (pane2Chapter || selectedChapter) : '';
        // Detect which chapter is currently visible and navigate to it on close
        const closeStoryModal = () => {
          if (storytimeScrollRef.current) {
            const pane = storytimeScrollRef.current;
            const paneTop = pane.getBoundingClientRect().top;
            // Find all chapter anchor divs and pick the last one above the midpoint
            const anchors = pane.querySelectorAll('[id^="story-ch-"]');
            let visibleCh = null;
            anchors.forEach(el => {
              const rect = el.getBoundingClientRect();
              if (rect.top - paneTop <= pane.clientHeight * 0.4) {
                const ch = parseInt(el.id.replace('story-ch-', ''));
                if (!isNaN(ch)) visibleCh = ch;
              }
            });
            if (visibleCh !== null) {
              setPane2Chapter(visibleCh);
              setSelectedChapter(visibleCh);
            }
          }
          setShowSearchModal(false);
        };
        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) closeStoryModal(); }}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeStoryModal(); } }}
          >
            <div style={{ background: isDarkMode ? '#2a2a2a' : isSepiaMode ? '#f4ecd8' : 'white', borderRadius: 16, padding: 24, width: '95%', maxWidth: 600, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>

              {/* Unified header */}
              {(() => {
                const activeBook = pane2Book || selectedBook;
                const activeChapter = pane2Chapter || selectedChapter;
                const bookDisplayName = activeBook ? (abbrevToBookName[activeBook.abbrev] || activeBook.abbrev) : '';
                const availableChapters = storytimeData
                  ? Object.keys(storytimeData)
                      .filter(k => k.startsWith(bookDisplayName + ' '))
                      .map(k => parseInt(k.slice(bookDisplayName.length + 1)))
                      .filter(n => !isNaN(n))
                      .sort((a, b) => a - b)
                  : [];
                const navBtnStyle = { background: isDarkMode ? '#3a3a3a' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: '0.78em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '3px 10px', fontWeight: 700 };
                const scrollToChapter = (ch) => {
                  setPane2Chapter(ch);
                  setSelectedChapter(ch);
                  const el = document.getElementById(`story-ch-${ch}`);
                  if (el && storytimeScrollRef.current) {
                    const pane = storytimeScrollRef.current;
                    const elRect = el.getBoundingClientRect();
                    const paneRect = pane.getBoundingClientRect();
                    pane.scrollTop = elRect.top - paneRect.top + pane.scrollTop - 8;
                  }
                };
                const goToBook = (book) => {
                  if (!book || !storytimeData) return;
                  if (book.abbrev !== selectedBook?.abbrev) setSelectedBook(book);
                  setPane2Book(book);
                  setPane2Chapter(1);
                  setSelectedChapter(1);
                  loadStorytimeForCurrent(book, 1);
                };
                const handlePrev = () => {
                  if (!activeBook) return;
                  const booksWithStories = bibleData.filter(b => {
                    const bn = abbrevToBookName[b.abbrev] || b.abbrev;
                    return storytimeData && Object.keys(storytimeData).some(k => k.startsWith(bn + ' '));
                  });
                  const idx = booksWithStories.findIndex(b => b.abbrev === activeBook.abbrev);
                  if (idx > 0) goToBook(booksWithStories[idx - 1]);
                };
                const handleNext = () => {
                  if (!activeBook) return;
                  const booksWithStories = bibleData.filter(b => {
                    const bn = abbrevToBookName[b.abbrev] || b.abbrev;
                    return storytimeData && Object.keys(storytimeData).some(k => k.startsWith(bn + ' '));
                  });
                  const idx = booksWithStories.findIndex(b => b.abbrev === activeBook.abbrev);
                  if (idx !== -1 && idx < booksWithStories.length - 1) goToBook(booksWithStories[idx + 1]);
                };
                const tabBg = isDarkMode ? '#1a1a1a' : isSepiaMode ? '#e8dfc8' : '#e5e7eb';
                const tabActiveBg = isDarkMode ? '#6d28d9' : '#7c3aed';
                return (
                  <div style={{ borderBottom: `1px solid ${isDarkMode ? '#444' : isSepiaMode ? '#c4b89a' : '#e0e0e0'}`, marginBottom: 8, paddingBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'nowrap' }}>
                      {/* Story / Intro tab toggle */}
                      <div style={{ display: 'flex', background: tabBg, borderRadius: 6, padding: 2, gap: 2, flexShrink: 0 }}>
                        <span
                          onClick={() => setStoryIntroTab('story')}
                          style={{ fontSize: '0.72em', fontWeight: 700, padding: '2px 8px', borderRadius: 4, cursor: 'pointer', background: storyIntroTab === 'story' ? tabActiveBg : 'transparent', color: storyIntroTab === 'story' ? '#fff' : isDarkMode ? '#aaa' : '#555', transition: 'background 0.15s' }}
                        >Story</span>
                        <span
                          onClick={() => setStoryIntroTab('intro')}
                          style={{ fontSize: '0.72em', fontWeight: 700, padding: '2px 8px', borderRadius: 4, cursor: 'pointer', background: storyIntroTab === 'intro' ? tabActiveBg : 'transparent', color: storyIntroTab === 'intro' ? '#fff' : isDarkMode ? '#aaa' : '#555', transition: 'background 0.15s' }}
                        >Intro</span>
                        <span
                          onClick={() => setStoryIntroTab('summary')}
                          style={{ fontSize: '0.72em', fontWeight: 700, padding: '2px 8px', borderRadius: 4, cursor: 'pointer', background: storyIntroTab === 'summary' ? tabActiveBg : 'transparent', color: storyIntroTab === 'summary' ? '#fff' : isDarkMode ? '#aaa' : '#555', transition: 'background 0.15s' }}
                        >Sum</span>
                      </div>
                      {/* Comm button — opens commentary modal for verse 1 of active chapter */}
                      <button
                        onClick={() => {
                          const abbrev = activeBook?.abbrev;
                          if (!abbrev) return;
                          const verses = getRightPaneChapterVerses(abbrev, activeChapter);
                          const raw = verses?.[0];
                          const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
                          setVerseModalData({
                            verseLabel: `${getBookName(abbrev)} ${activeChapter}:1`,
                            verseText: verseStr,
                            bookAbbrev: abbrev,
                            chapter: activeChapter,
                            verseNumber: 1,
                          });
                          closeStoryModal();
                        }}
                        style={navBtnStyle}
                        title="Open commentary"
                      >commen</button>
                      {/* Outline button */}
                      <button
                        onClick={() => { closeStoryModal(); setShowOutlineModal(true); }}
                        style={navBtnStyle}
                        title="Open outline"
                      >outline</button>

                      {/* Story-tab controls */}
                      {storyIntroTab === 'story' && storytimeContent && (
                        <>
                          <span style={{ fontSize: '0.85em', fontWeight: 700, color: isDarkMode ? '#c4b5fd' : '#7c3aed', flexShrink: 0 }}>
                            {bookDisplayName}
                          </span>
                          <select
                            value={activeChapter}
                            onChange={(e) => scrollToChapter(parseInt(e.target.value))}
                            style={{ fontSize: '0.8em', padding: '2px 4px', borderRadius: 5, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#1a1a1a' : '#fff', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer' }}
                            title="Jump to chapter"
                          >
                            {availableChapters.length > 0
                              ? availableChapters.map(ch => <option key={ch} value={ch}>Ch {ch}</option>)
                              : <option value={activeChapter}>Ch {activeChapter}</option>
                            }
                          </select>
                          <span style={{ width: 1, alignSelf: 'stretch', background: isDarkMode ? '#555' : '#ddd', margin: '0 2px', flexShrink: 0 }} />
                          <button
                            onClick={() => setStorytimeFontSize(s => Math.max(0.6, s - 0.1))}
                            style={{ background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '2px 6px', fontWeight: 'bold' }}
                            title="Decrease font size"
                          >A−</button>
                          <button
                            onClick={() => setStorytimeFontSize(s => Math.min(2.0, s + 0.1))}
                            style={{ background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '2px 6px', fontWeight: 'bold' }}
                            title="Increase font size"
                          >A+</button>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(storytimeContent)
                                .then(() => alert('Copied to clipboard'))
                                .catch(err => alert('Failed to copy: ' + err));
                            }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85em', color: isDarkMode ? '#aaa' : '#666', padding: '2px 4px' }}
                            title="Copy to clipboard"
                          >📋</button>
                        </>
                      )}

                      {/* Intro-tab controls */}
                      {storyIntroTab === 'intro' && (
                        <>
                          <span style={{ width: 1, alignSelf: 'stretch', background: isDarkMode ? '#555' : '#ddd', margin: '0 2px', flexShrink: 0 }} />
                          <button
                            onClick={() => setIntroFontSize(s => Math.max(9, s - 1))}
                            style={{ background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '2px 6px', fontWeight: 'bold' }}
                            title="Decrease font size"
                          >A−</button>
                          <button
                            onClick={() => setIntroFontSize(s => Math.min(24, s + 1))}
                            style={{ background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '2px 6px', fontWeight: 'bold' }}
                            title="Increase font size"
                          >A+</button>
                        </>
                      )}

                      {/* Summary-tab controls */}
                      {storyIntroTab === 'summary' && (() => {
                        const sumChapters = summaryData
                          ? Object.keys(summaryData)
                              .filter(k => k.slice(0, k.lastIndexOf(' ')) === bookDisplayName)
                              .map(k => parseInt(k.slice(k.lastIndexOf(' ') + 1), 10))
                              .filter(n => !isNaN(n))
                              .sort((a, b) => a - b)
                          : [];
                        const goToChapter = (ch) => { setPane2Chapter(ch); setSelectedChapter(ch); };
                        const idx = sumChapters.indexOf(activeChapter);
                        const entry = summaryData ? summaryData[`${bookDisplayName} ${activeChapter}`] : null;
                        return (
                          <>
                            <span style={{ fontSize: '0.85em', fontWeight: 700, color: isDarkMode ? '#c4b5fd' : '#7c3aed', flexShrink: 0 }}>
                              {bookDisplayName}
                            </span>
                            <button
                              onClick={() => { if (idx > 0) goToChapter(sumChapters[idx - 1]); }}
                              disabled={idx <= 0}
                              style={{ ...navBtnStyle, opacity: idx <= 0 ? 0.4 : 1, cursor: idx <= 0 ? 'default' : 'pointer', padding: '3px 7px' }}
                              title="Previous chapter"
                            >‹</button>
                            <select
                              value={activeChapter}
                              onChange={(e) => goToChapter(parseInt(e.target.value, 10))}
                              style={{ fontSize: '0.8em', padding: '2px 4px', borderRadius: 5, border: `1px solid ${isDarkMode ? '#555' : '#ccc'}`, background: isDarkMode ? '#1a1a1a' : '#fff', color: isDarkMode ? '#e0e0e0' : '#333', cursor: 'pointer' }}
                              title="Jump to chapter"
                            >
                              {sumChapters.length > 0
                                ? sumChapters.map(ch => <option key={ch} value={ch}>Ch {ch}</option>)
                                : <option value={activeChapter}>Ch {activeChapter}</option>
                              }
                            </select>
                            <button
                              onClick={() => { if (idx !== -1 && idx < sumChapters.length - 1) goToChapter(sumChapters[idx + 1]); }}
                              disabled={idx === -1 || idx >= sumChapters.length - 1}
                              style={{ ...navBtnStyle, opacity: (idx === -1 || idx >= sumChapters.length - 1) ? 0.4 : 1, cursor: (idx === -1 || idx >= sumChapters.length - 1) ? 'default' : 'pointer', padding: '3px 7px' }}
                              title="Next chapter"
                            >›</button>
                            <span style={{ width: 1, alignSelf: 'stretch', background: isDarkMode ? '#555' : '#ddd', margin: '0 2px', flexShrink: 0 }} />
                            <button
                              onClick={() => setIntroFontSize(s => Math.max(9, s - 1))}
                              style={{ background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '2px 6px', fontWeight: 'bold' }}
                              title="Decrease font size"
                            >A−</button>
                            <button
                              onClick={() => setIntroFontSize(s => Math.min(24, s + 1))}
                              style={{ background: isDarkMode ? '#444' : isSepiaMode ? '#d4c9a8' : '#e5e7eb', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#e0e0e0' : '#333', padding: '2px 6px', fontWeight: 'bold' }}
                              title="Increase font size"
                            >A+</button>
                            {entry && (
                              <button
                                onClick={() => {
                                  const lines = [
                                    `${bookDisplayName} ${activeChapter}`,
                                    '',
                                    entry.overview,
                                    '',
                                    ...(entry.sections || []).map(s => {
                                      const range = s.start_verse === s.end_verse
                                        ? `${activeChapter}:${s.start_verse}`
                                        : `${activeChapter}:${s.start_verse}-${s.end_verse}`;
                                      return `${range}  ${s.heading}`;
                                    }),
                                  ];
                                  navigator.clipboard.writeText(lines.join('\n'))
                                    .then(() => alert('Copied to clipboard'))
                                    .catch(err => alert('Failed to copy: ' + err));
                                }}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85em', color: isDarkMode ? '#aaa' : '#666', padding: '2px 4px' }}
                                title="Copy summary to clipboard"
                              >📋</button>
                            )}
                          </>
                        );
                      })()}

                      <div style={{ flex: 1 }} />

                      {/* Cursive send (story tab only) */}
                      {storyIntroTab === 'story' && storytimeContent && (
                        <button
                          onClick={() => {
                            const raw = storytimeContent || '';
                            let t = raw;
                            t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
                            t = t.replace(/^#{1,6}\s+/gm, '');
                            t = t.replace(/\*\*\*(.+?)\*\*\*/g, '$1');
                            t = t.replace(/\*\*(.+?)\*\*/g, '$1');
                            t = t.replace(/__(.+?)__/g, '$1');
                            t = t.replace(/\*(.+?)\*/g, '$1');
                            t = t.replace(/_(.+?)_/g, '$1');
                            t = t.replace(/`([^`]+)`/g, '$1');
                            t = t.replace(/^>\s?/gm, '');
                            t = t.replace(/^[-*]{3,}\s*$/gm, '');
                            t = t.replace(/^\|.*\|$/gm, '');
                            t = t.replace(/^[-|:\s]+$/gm, '');
                            t = t.replace(/^[-*+]\s+/gm, '');
                            t = t.replace(/^\d+\.\s+/gm, '');
                            t = t.replace(/\n{3,}/g, '\n\n');
                            const cleaned = t.trim();
                            const clean = cleaned.replace(/\s+/g, ' ').trim();
                            if (!clean) return;
                            let out;
                            const hasAtMarkers = /(?:^|\n)\s*@\S/.test(cleaned);
                            if (hasAtMarkers) {
                              out = cleaned.split(/\n(?=\s*@\S)/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
                            } else {
                              out = [];
                              const MAX = 500;
                              let i = 0;
                              while (i < clean.length) {
                                if (clean.length - i <= MAX) { out.push(clean.slice(i).trim()); break; }
                                let end = i + MAX;
                                const slice = clean.slice(i, end);
                                const sentEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
                                if (sentEnd > MAX / 2) {
                                  end = i + sentEnd + 1;
                                } else {
                                  const sp = clean.lastIndexOf(' ', end);
                                  if (sp > i + MAX / 2) end = sp;
                                }
                                out.push(clean.slice(i, end).trim());
                                i = end;
                              }
                            }
                            setCursiveClipboardBuckets(out);
                            setCursiveBucketIndex(-1);
                            setCursiveSource('story'); localStorage.setItem('cursive-source', 'story');
                            if (window._cursiveTimer) { clearTimeout(window._cursiveTimer); window._cursiveTimer = null; }
                            setShowSearchModal(false);
                            setShowCursiveModal(true);
                          }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.75em', color: isDarkMode ? '#d97706' : '#b45309', padding: '2px 4px', fontWeight: 'bold' }}
                          title="Send to Cursive"
                        >✍️</button>
                      )}

                      <button
                        onClick={() => closeStoryModal()}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.1em', color: isDarkMode ? '#aaa' : '#888', padding: '2px 4px', fontWeight: 700, lineHeight: 1 }}
                        title="Close (Esc)"
                      >✕</button>
                    </div>
                  </div>
                );
              })()}

              {/* Story content */}
              {storyIntroTab === 'story' && storytimeContent && (
                <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
                  <div ref={storytimeScrollRef} className={isDarkMode ? 'scrollbar-dark' : isSepiaMode ? 'scrollbar-sepia' : ''} style={{ overflowY: 'auto', flex: 1, fontSize: `${storytimeFontSize}em`, lineHeight: 1.7, color: isDarkMode ? '#d0d0d0' : isSepiaMode ? '#5a5a5a' : '#333', whiteSpace: 'pre-wrap', direction: 'rtl', scrollbarColor: isDarkMode ? '#555 #2a2a2a' : isSepiaMode ? '#c4b89a #f4ecd8' : undefined }}><div style={{ direction: 'ltr' }}>
                    {storytimeContent.split('\n').map((line, i) => {
                      // eslint-disable-next-line no-control-regex
                      const chMatch = line.match(/^\x00CH:(\d+)\x00$/);
                      if (chMatch) {
                        const ch = parseInt(chMatch[1]);
                        const activeBook = pane2Book || selectedBook;
                        const bookDisplayName = activeBook ? (abbrevToBookName[activeBook.abbrev] || activeBook.abbrev) : '';
                        return (
                          <div key={i} id={`story-ch-${ch}`} style={{ borderTop: `2px solid ${isDarkMode ? '#6d28d9' : '#8b5cf6'}`, margin: '24px 0 12px', paddingTop: 8 }}>
                            <span style={{ fontSize: '0.8em', fontWeight: 700, color: isDarkMode ? '#c4b5fd' : '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              {bookDisplayName} — Chapter {ch}
                            </span>
                          </div>
                        );
                      }
                      if (line.startsWith('# ')) return <h2 key={i} style={{ fontSize: '1.2em', fontWeight: 'bold', margin: '8px 0' }}>{line.slice(2)}</h2>;
                      if (line.startsWith('## ')) return <h3 key={i} style={{ fontSize: '1.05em', fontWeight: 'bold', margin: '12px 0 4px' }}>{line.slice(3)}</h3>;
                      if (line.startsWith('### ')) return <h4 key={i} style={{ fontSize: '0.95em', fontWeight: 'bold', margin: '10px 0 4px' }}>{line.slice(4)}</h4>;
                      if (line.startsWith('---')) return <hr key={i} style={{ border: 'none', borderTop: `1px solid ${isDarkMode ? '#555' : isSepiaMode ? '#c4b89a' : '#ddd'}`, margin: '12px 0' }} />;
                      if (line.trim() === '') return <div key={i} style={{ height: 8 }} />;
                      const parts = line.split(/(\*\*[^*]+\*\*)/g);
                      return <p key={i} style={{ margin: '4px 0' }}>{parts.map((part, j) =>
                        part.startsWith('**') && part.endsWith('**')
                          ? <strong key={j}>{part.slice(2, -2)}</strong>
                          : part
                      )}</p>;
                    })}
                  </div></div>
                </div>
              )}

              {/* No story available message */}
              {storyIntroTab === 'story' && !storytimeContent && (() => {
                const byBook = {};
                if (storytimeData) {
                  Object.keys(storytimeData).forEach(k => {
                    const lastSpace = k.lastIndexOf(' ');
                    const bk = k.slice(0, lastSpace);
                    const ch = parseInt(k.slice(lastSpace + 1));
                    if (!isNaN(ch)) {
                      if (!byBook[bk]) byBook[bk] = [];
                      byBook[bk].push(ch);
                    }
                  });
                  Object.values(byBook).forEach(arr => arr.sort((a, b) => a - b));
                }
                const bookEntries = Object.entries(byBook);
                return (
                  <div style={{ marginTop: 12, overflowY: 'auto', flex: 1 }}>
                    <p style={{ fontSize: 13, color: isDarkMode ? '#888' : '#999', fontStyle: 'italic', marginBottom: 12, textAlign: 'center' }}>
                      No Story Time available for this chapter.
                    </p>
                    {bookEntries.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {bookEntries.map(([bk, chapters]) => (
                          <div key={bk} style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#c4b5fd' : '#7c3aed', minWidth: 80, flexShrink: 0 }}>
                              {bk}
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {chapters.map(ch => (
                                <button
                                  key={ch}
                                  onClick={() => {
                                    const story = storytimeData[`${bk} ${ch}`];
                                    if (!story) return;
                                    const targetBook = bibleData.find(b => (abbrevToBookName[b.abbrev] || b.abbrev) === bk);
                                    if (targetBook) {
                                      setSelectedBook(targetBook);
                                      setPane2Book(targetBook);
                                      setPane2Chapter(ch);
                                      setSelectedChapter(ch);
                                    }
                                    setStorytimeContent(story);
                                  }}
                                  style={{
                                    padding: '2px 8px', fontSize: 11, border: `1px solid ${isDarkMode ? '#555' : '#d1d5db'}`,
                                    borderRadius: 5, cursor: 'pointer', background: isDarkMode ? '#333' : '#f3f4f6',
                                    color: isDarkMode ? '#d0d0d0' : '#555', fontWeight: 500
                                  }}
                                >
                                  {ch}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Intro content */}
              {storyIntroTab === 'summary' && (() => {
                const sumBook = pane2Book || selectedBook;
                const sumChapter = pane2Chapter || selectedChapter;
                const sumBookName = sumBook ? (abbrevToBookName[sumBook.abbrev] || sumBook.abbrev) : '';
                const entry = summaryData ? (summaryData[`${sumBookName} ${sumChapter}`] || null) : null;
                const goToVerse = (verse) => {
                  const fullRef = `${sumBookName} ${sumChapter}:${verse}`;
                  navigateToRefWithHighlight(fullRef);
                  if (introToastTimerRef.current) clearTimeout(introToastTimerRef.current);
                  setIntroToast({ text: `${sumChapter}:${verse}`, id: Date.now() });
                  introToastTimerRef.current = setTimeout(() => setIntroToast(null), 5000);
                  closeStoryModal();
                };
                return (
                  <div ref={summaryModalScrollRef} className={isDarkMode ? 'scrollbar-dark' : isSepiaMode ? 'scrollbar-sepia' : ''} style={{ flex: 1, overflowY: 'auto', textAlign: 'left', fontSize: introFontSize, lineHeight: 1.7, color: isDarkMode ? '#d0d0d0' : isSepiaMode ? '#5a5a5a' : '#333', scrollbarColor: isDarkMode ? '#555 #2a2a2a' : isSepiaMode ? '#c4b89a #f4ecd8' : undefined }}>
                    {!summaryData ? (
                      <div style={{ color: isDarkMode ? '#888' : '#999', fontStyle: 'italic', fontSize: 13 }}>Loading…</div>
                    ) : !entry ? (
                      <div style={{ color: isDarkMode ? '#888' : '#999', fontStyle: 'italic', fontSize: 13 }}>No summary available for {sumBookName} {sumChapter}.</div>
                    ) : (
                      <>
                        <div style={{ fontSize: 11, color: isDarkMode ? '#666' : '#aaa', marginBottom: 10, fontStyle: 'italic', borderBottom: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, paddingBottom: 6 }}>
                          {sumBookName} {sumChapter} — click a verse range to navigate
                        </div>
                        <div style={{ marginBottom: 14 }}>{entry.overview}</div>
                        {(entry.sections || []).map((section, i) => {
                          const range = section.start_verse === section.end_verse
                            ? `${sumChapter}:${section.start_verse}`
                            : `${sumChapter}:${section.start_verse}–${section.end_verse}`;
                          return (
                            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'baseline', marginBottom: 6 }}>
                              <span
                                onClick={() => goToVerse(section.start_verse)}
                                style={{ flexShrink: 0, color: isDarkMode ? '#93c5fd' : '#1d4ed8', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline', textDecorationStyle: 'dotted', fontVariantNumeric: 'tabular-nums' }}
                                title={`Go to ${range}`}
                              >{range}</span>
                              <span>{section.heading}</span>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                );
              })()}

              {storyIntroTab === 'intro' && (() => {
                const introBookAbbrev = selectedBook?.abbrev;
                const introBookName = introBookAbbrev ? (getBookName(introBookAbbrev) || introBookAbbrev) : '';
                const introText = introData?.[introBookAbbrev] ?? (introLoaded ? '' : null);
                const introLines = (introText || '').split('\n');
                // Parse chapter:verse refs from a line
                const parseIntroRefs = (line) => {
                  const RE = /\((\d+):(\d+)(?:[–-]\d+(?::\d+)?)?\)/g;
                  const refs = [];
                  let m;
                  while ((m = RE.exec(line)) !== null) {
                    const inner = m[0].slice(1, -1);
                    refs.push({ start: m.index, end: m.index + m[0].length, chapter: parseInt(m[1], 10), verse: parseInt(m[2], 10), displayText: m[0], refInner: inner });
                  }
                  return refs;
                };
                const renderIntroLine = (line, idx) => {
                  if (!line.trim()) return <div key={idx} style={{ height: 8 }} />;
                  const refs = parseIntroRefs(line);
                  const indent = line.match(/^(\s+)/)?.[1]?.length ?? 0;
                  if (refs.length === 0) {
                    return <div key={idx} style={{ marginBottom: 2, lineHeight: 1.6, paddingLeft: indent * 6 }}>{line}</div>;
                  }
                  const parts = [];
                  let pos = 0;
                  for (const ref of refs) {
                    if (ref.start > pos) parts.push(<span key={`t${pos}`}>{line.slice(pos, ref.start)}</span>);
                    const fullRef = `${introBookName} ${ref.chapter}:${ref.verse}`;
                    parts.push(
                      <span
                        key={`r${ref.start}`}
                        onClick={() => {
                          navigateToRefWithHighlight(fullRef);
                          if (introToastTimerRef.current) clearTimeout(introToastTimerRef.current);
                          const id = Date.now();
                          setIntroToast({ text: ref.refInner, id });
                          introToastTimerRef.current = setTimeout(() => setIntroToast(null), 5000);
                          closeStoryModal();
                        }}
                        style={{ color: isDarkMode ? '#93c5fd' : '#1d4ed8', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline', textDecorationStyle: 'dotted', padding: '0 1px', borderRadius: 2 }}
                        title={`Go to ${ref.refInner}`}
                      >{ref.displayText}</span>
                    );
                    pos = ref.end;
                  }
                  if (pos < line.length) parts.push(<span key={`t${pos}`}>{line.slice(pos)}</span>);
                  return <div key={idx} style={{ marginBottom: 2, lineHeight: 1.6, paddingLeft: indent * 6 }}>{parts}</div>;
                };
                return (
                  <div ref={introModalScrollRef} className={isDarkMode ? 'scrollbar-dark' : isSepiaMode ? 'scrollbar-sepia' : ''} style={{ flex: 1, overflowY: 'auto', fontSize: introFontSize, lineHeight: 1.7, color: isDarkMode ? '#d0d0d0' : isSepiaMode ? '#5a5a5a' : '#333', scrollbarColor: isDarkMode ? '#555 #2a2a2a' : isSepiaMode ? '#c4b89a #f4ecd8' : undefined }}>
                    {introText === null ? (
                      <div style={{ color: isDarkMode ? '#888' : '#999', fontStyle: 'italic', fontSize: 13 }}>Loading…</div>
                    ) : introText ? (
                      <>
                        <div style={{ fontSize: 11, color: isDarkMode ? '#666' : '#aaa', marginBottom: 10, fontStyle: 'italic', borderBottom: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`, paddingBottom: 6 }}>
                          Click a reference <span style={{ color: isDarkMode ? '#93c5fd' : '#1d4ed8', fontWeight: 600 }}>(1:1–2:3)</span> to navigate
                        </div>
                        {introLines.map((line, i) => renderIntroLine(line, i))}
                      </>
                    ) : (
                      <div style={{ color: isDarkMode ? '#888' : '#999', fontStyle: 'italic', fontSize: 13 }}>No introduction available for {introBookName}.</div>
                    )}
                  </div>
                );
              })()}

              <div style={{ position: 'relative', marginTop: 8 }}>
                {storyIntroTab === 'story' && storytimeContent && (
                  <>
                    <button
                      onClick={() => {
                        const el = storytimeScrollRef.current;
                        if (!el) return;
                        el.scrollTop = Math.max(0, el.scrollTop - el.clientHeight * 0.9);
                      }}
                      style={{ position: 'absolute', right: 8, bottom: 100, zIndex: 10, width: 40, height: 40, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                      title="Page up"
                    >
                      <svg width="36" height="36" viewBox="0 0 64 64"><path d="M8 44 L32 20 L56 44" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                    <button
                      onClick={() => {
                        const el = storytimeScrollRef.current;
                        if (!el) return;
                        const maxScroll = el.scrollHeight - el.clientHeight;
                        el.scrollTop = Math.min(maxScroll, el.scrollTop + el.clientHeight * 0.9);
                      }}
                      style={{ position: 'absolute', right: 8, bottom: 52, zIndex: 10, width: 40, height: 40, background: 'rgba(0,0,0,0.08)', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,1)', opacity: 0.15, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.12)'; e.currentTarget.style.opacity = '0.2'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.08)'; e.currentTarget.style.opacity = '0.15'; e.currentTarget.style.transform = ''; }}
                      title="Page down"
                    >
                      <svg width="36" height="36" viewBox="0 0 64 64"><path d="M8 20 L32 44 L56 20" stroke="rgba(0,0,0,0.7)" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Book Navigation Modal (backtick) */}
      {showBookNavModal && (() => {
        const bookNavCodes = {
          // Numbered books
          '1c': '1ch',  '1co': '1co',
          '2c': '2ch',  '2co': '2co',
          '1j': '1jo',  '2j': '2jo',  '3j': '3jo',
          '1k': '1kgs', '2k': '2kgs',
          '1p': '1pe',  '2p': '2pe',
          '1s': '1sm',  '2s': '2sm',
          '1t': '1ts',  '1th': '1ts', '1ti': '1tm',
          '2t': '2ts',  '2th': '2ts', '2ti': '2tm',
          // A: Acts (bare), Amos
          'a': 'act', 'ac': 'act', 'am': 'am',
          // C: Colossians
          'c': 'cl',
          // D: Daniel (bare), Deuteronomy
          'd': 'dn', 'de': 'dt',
          // E: Ecclesiastes (bare), Ephesians, Esther, Exodus, Ezekiel, Ezra
          'e': 'ec', 'ep': 'eph', 'es': 'et', 'ex': 'ex', 'ez': 'ez', 'ezr': 'ezr',
          // G: Galatians (bare), Genesis
          'g': 'gl', 'ge': 'gn',
          // H: Habakkuk (bare+hab), Haggai, Hebrews, Hosea
          'h': 'hk', 'ha': 'hg', 'hab': 'hk', 'he': 'hb', 'ho': 'ho',
          // I: Isaiah
          'i': 'is',
          // J: James (bare+ja), Jeremiah, Job, Joel, John, Jonah, Joshua, Jude, Judges
          'j': 'jm', 'ja': 'jm', 'je': 'jr',
          'jo': 'job', 'joe': 'jl', 'joh': 'jo',
          'jon': 'jn', 'jos': 'js',
          'jude': 'jd', 'judg': 'jud',
          // L: Leviticus (bare), Lamentations, Luke
          'l': 'lv', 'la': 'lm', 'lu': 'lk',
          // M: Malachi (bare+ma+mal), Mark, Matthew (mat+mt), Micah
          'm': 'ml', 'ma': 'ml', 'mal': 'ml', 'mar': 'mk', 'mat': 'mt', 'mt': 'mt', 'mi': 'mi',
          // N: Nahum (bare+na), Nehemiah, Numbers
          'n': 'na', 'na': 'na', 'ne': 'ne', 'nu': 'nm',
          // O: Obadiah
          'o': 'ob',
          // P: Philemon (bare+ph+phi+phil), Philippians (phili), Proverbs, Psalms
          'p': 'phm', 'ph': 'phm', 'phi': 'phm', 'phil': 'phm', 'phili': 'ph',
          'pr': 'prv', 'ps': 'ps',
          // R: Revelation (bare), Romans, Ruth
          'r': 're', 'ro': 'rm', 'ru': 'rt',
          // S: Song of Songs
          's': 'so',
          // T: Titus
          't': 'tt',
          // Z: Zechariah (bare+ze+zec), Zephaniah
          'z': 'zc', 'ze': 'zc', 'zec': 'zc', 'zep': 'zp',
        };
        const codeList = [
          // Old Testament
          ['Ge', 'Genesis'], ['Ex', 'Exodus'], ['L', 'Leviticus'], ['Nu', 'Numbers'], ['De', 'Deuteronomy'],
          ['Jos', 'Joshua'], ['Judg', 'Judges'], ['Ru', 'Ruth'], ['1S', '1 Samuel'], ['2S', '2 Samuel'],
          ['1K', '1 Kings'], ['2K', '2 Kings'], ['1C', '1 Chronicles'], ['2C', '2 Chronicles'],
          ['Ezr', 'Ezra'], ['Ne', 'Nehemiah'], ['Es', 'Esther'], ['Jo', 'Job'], ['Ps', 'Psalms'], ['Pr', 'Proverbs'],
          ['E', 'Ecclesiastes'], ['S', 'Song of Songs'], ['I', 'Isaiah'], ['Je', 'Jeremiah'], ['La', 'Lamentations'],
          ['Ez', 'Ezekiel'], ['D', 'Daniel'], ['Ho', 'Hosea'], ['Joe', 'Joel'], ['Am', 'Amos'],
          ['O', 'Obadiah'], ['Jon', 'Jonah'], ['Mi', 'Micah'], ['N', 'Nahum'], ['H', 'Habakkuk'],
          ['Zep', 'Zephaniah'], ['Ha', 'Haggai'], ['Z', 'Zechariah'], ['Mal', 'Malachi'],
          // New Testament
          ['Mt', 'Matthew'], ['Mar', 'Mark'], ['Lu', 'Luke'], ['Joh', 'John'],
          ['Ac', 'Acts'], ['Ro', 'Romans'], ['1Co', '1 Corinthians'], ['2Co', '2 Corinthians'],
          ['G', 'Galatians'], ['Ep', 'Ephesians'], ['Phili', 'Philippians'], ['C', 'Colossians'],
          ['1Th', '1 Thessalonians'], ['2Th', '2 Thessalonians'], ['1Ti', '1 Timothy'], ['2Ti', '2 Timothy'],
          ['T', 'Titus'], ['P', 'Philemon'], ['He', 'Hebrews'],
          ['J', 'James'], ['1P', '1 Peter'], ['2P', '2 Peter'],
          ['1J', '1 John'], ['2J', '2 John'], ['3J', '3 John'],
          ['Jude', 'Jude'], ['R', 'Revelation'],
        ];
        const input = bookNavInput.trim().toLowerCase();
        const close = () => { setShowBookNavModal(false); setBookNavInput(''); };

        // Pure number → go to that chapter in the current book
        const pureNumber = /^\d+$/.test(input) ? parseInt(input) : null;

        // Otherwise split into book-part + optional trailing chapter number
        // e.g. "he 2", "he2", "1co 3" → bookPart + chapterNum
        const chapterMatch = pureNumber === null ? input.match(/^(.*?)\s*(\d+)$/) : null;
        const bookPart = chapterMatch ? chapterMatch[1].trim() : input;
        const chapterNum = chapterMatch ? parseInt(chapterMatch[2]) : 1;

        // Longest-prefix match on bookPart
        let matchedAbbrev = null;
        for (let len = bookPart.length; len >= 1; len--) {
          const prefix = bookPart.slice(0, len);
          if (bookNavCodes[prefix]) { matchedAbbrev = bookNavCodes[prefix]; break; }
        }
        const matchedBook = matchedAbbrev && bibleData?.find(b => b.abbrev === matchedAbbrev);

        // Label shown below the input
        const validPureChapter = pureNumber !== null && selectedBook && pureNumber >= 1 && pureNumber <= selectedBook.chapters.length;
        const validBookChapter = matchedBook && (chapterNum < 1 || chapterNum > matchedBook.chapters.length) ? false : !!matchedBook;
        const displayLabel = pureNumber !== null
          ? (validPureChapter ? `→ ${getBookName(selectedBook.abbrev)} ${pureNumber}` : input.length > 0 ? 'No match' : '')
          : matchedBook
            ? `→ ${getBookName(matchedAbbrev)}${chapterNum > 1 ? ` ${chapterNum}` : ''}`
            : input.length > 0 ? 'No match' : '';
        const displayOk = pureNumber !== null ? validPureChapter : !!matchedBook && (chapterNum >= 1 && chapterNum <= (matchedBook?.chapters?.length || 999));

        const handleNavigate = () => {
          if (pureNumber !== null) {
            if (validPureChapter) { handleChapterSelect(pureNumber); close(); }
            return;
          }
          if (matchedBook) {
            handleBookSelect(matchedAbbrev); // sets chapter to 1
            if (chapterNum > 1 && chapterNum <= matchedBook.chapters.length) {
              // Override chapter; React batches these with the above setState calls
              setSelectedChapter(chapterNum);
              setPrimaryReading({ book: matchedBook, chapter: chapterNum });
            }
            close();
          }
        };
        return (
          <div
            style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 10001, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
            onClick={(e) => { if (e.target === e.currentTarget) { setShowBookNavModal(false); setBookNavInput(''); } }}
          >
            <div style={{ background: isDarkMode ? '#2a2a2a' : 'white', borderRadius: 16, padding: 24, width: 320, boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.1em', color: isDarkMode ? '#e0e0e0' : '#333', textAlign: 'center' }}>Go to Book</h3>
              <input
                autoFocus
                value={bookNavInput}
                onChange={e => setBookNavInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') { handleNavigate(); e.preventDefault(); }
                  if (e.key === 'Escape') { setShowBookNavModal(false); setBookNavInput(''); e.preventDefault(); }
                  e.stopPropagation();
                }}
                placeholder="Type code (e.g. G, Je, Ps…)"
                style={{ width: '100%', padding: '8px 12px', fontSize: 16, borderRadius: 8, border: `1px solid ${isDarkMode ? '#555' : '#ddd'}`, background: isDarkMode ? '#1e1e1e' : '#f9f9f9', color: isDarkMode ? '#e0e0e0' : '#333', boxSizing: 'border-box', outline: 'none' }}
              />
              <div style={{ marginTop: 8, minHeight: 28, textAlign: 'center', fontSize: 15, fontWeight: 600, color: displayOk ? (isDarkMode ? '#86efac' : '#16a34a') : (input.length > 0 ? (isDarkMode ? '#f87171' : '#dc2626') : (isDarkMode ? '#666' : '#aaa')) }}>
                {displayLabel}
              </div>
              <details style={{ marginTop: 12 }}>
                <summary style={{ fontSize: 11, color: isDarkMode ? '#888' : '#999', cursor: 'pointer', userSelect: 'none' }}>Show codes</summary>
                <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 16px', fontSize: 11 }}>
                  {codeList.map(([code, book]) => (
                    <div key={code} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontWeight: 700, color: isDarkMode ? '#93c5fd' : '#1d4ed8', minWidth: 28 }}>{code}</span>
                      <span style={{ color: isDarkMode ? '#ccc' : '#555' }}>{book}</span>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          </div>
        );
      })()}

      <CopyChaptersModal
        isOpen={showCopyChaptersModal && !!selectedBook}
        onClose={closeCopyChaptersModal}
        books={copyChapterBooks}
        initialBookIndex={Math.max(0, copyChapterBooks.findIndex(book => book.name === (selectedBook?.book || getBookName(selectedBook?.abbrev))))}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
      />
      <FurtherReadingModal open={showFiguresModal} onClose={() => setShowFiguresModal(false)} />
      <SongMemorizeModal
        open={!!songMemorizeData?.sections?.length}
        onClose={() => setSongMemorizeData(null)}
        sections={songMemorizeData?.sections || []}
        songTitle={songMemorizeData?.songTitle || ''}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
      />
      <ChineseBreakdownModal
        open={!!chineseBreakdownData}
        onClose={() => setChineseBreakdownData(null)}
        bookName={chineseBreakdownData?.bookName}
        chapter={chineseBreakdownData?.chapter}
        startVerseNumber={chineseBreakdownData?.verseNumber}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
      />
      <VerseMemorizeModal
        open={!!memorizeModalData}
        onClose={() => setMemorizeModalData(null)}
        verseLabel={memorizeModalData?.verseLabel}
        verseText={memorizeModalData?.verseText}
        bookName={memorizeModalData?.bookName}
        chapter={memorizeModalData?.chapter}
        startVerseNumber={memorizeModalData?.verseNumber}
        chapterVerses={memorizeModalData?.chapterVerses}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
      />
      <HintsModal open={showHintsModal} onClose={() => setShowHintsModal(false)} isDarkMode={isDarkMode} isSepiaMode={isSepiaMode} />
      <RhymeSongsModal
        open={showRhymeSongsModal}
        onClose={() => setShowRhymeSongsModal(false)}
        baseUrl={getBaseUrl()}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
        onOpenChapter={handleOpenRhymeSongChapter}
      />
      <VerseCommentaryModal
        open={!!verseModalData}
        onClose={() => setVerseModalData(null)}
        verseLabel={verseModalData?.verseLabel}
        verseText={verseModalData?.verseText}
        bookAbbrev={verseModalData?.bookAbbrev}
        chapter={verseModalData?.chapter}
        verseNumber={verseModalData?.verseNumber}
        totalVerses={verseModalTotalVerses}
        onNavigateVerse={handleVerseModalNavigate}
        prevVerse={verseModalNeighbors().prev}
        nextVerse={verseModalNeighbors().next}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
        onOpenStory={() => {
          setVerseModalData(null);
          loadStorytimeForCurrent();
          setStoryIntroTab('story');
          setShowSearchModal(true);
          setSearchStartRef('');
        }}
        onOpenIntro={() => {
          setVerseModalData(null);
          loadStorytimeForCurrent();
          setStoryIntroTab('intro');
          setShowSearchModal(true);
          setSearchStartRef('');
        }}
        onOpenOutline={() => {
          setVerseModalData(null);
          setShowOutlineModal(true);
        }}
      />
      <ChapterAudioModal
        open={showChapterAudioModal}
        onClose={() => setShowChapterAudioModal(false)}
        bookAbbrev={selectedBook?.abbrev}
        bookName={selectedBook ? selectedBook.name || selectedBook.abbrev : ''}
        currentChapter={selectedChapter}
        chapterCount={selectedBook ? selectedBook.chapters.length : 0}
        onChapterChange={(ch) => { if (selectedBook && ch !== selectedChapter && ch >= 1 && ch <= selectedBook.chapters.length) handleChapterSelect(ch); }}
        isDarkMode={isDarkMode}
        isSepiaMode={isSepiaMode}
      />
      <ClassicalMusicModal ref={classicalRef} open={showClassicalModal} onClose={() => setShowClassicalModal(false)} onPlayingChange={setClassicalPlaying} />
      <YouTubeVideoModal ref={youtubeModalRef} open={showYouTubeModal} onClose={() => setShowYouTubeModal(false)} onOpen={() => setShowYouTubeModal(true)} bookAbbrev={selectedBook?.abbrev} currentChapter={selectedChapter} onPlayingChange={setIsYouTubePlaying} onChapterChange={(ch) => { if (selectedBook && ch !== selectedChapter && ch >= 1 && ch <= selectedBook.chapters.length) handleChapterSelect(ch); }} ytMode={ytMode} onYtModeChange={handleYtModeChange} />
      <YouTubeVideoModal ref={dramatizedModalRef} isDramatized open={showDramatizedModal} onClose={() => setShowDramatizedModal(false)} onOpen={() => setShowDramatizedModal(true)} bookAbbrev={selectedBook?.abbrev} currentChapter={selectedChapter} onPlayingChange={setIsDramatizedPlaying} onChapterChange={(ch) => { if (selectedBook && ch !== selectedChapter && ch >= 1 && ch <= selectedBook.chapters.length) handleChapterSelect(ch); }} ytMode={ytMode} onYtModeChange={handleYtModeChange} />


      {/* Outline Modal */}
      {showOutlineModal && (() => {
        const oBook = pane2Book || selectedBook;
        const oChapter = pane2Chapter || selectedChapter;
        const oBookName = oBook ? (oBook.book || oBook.abbrev) : '';
        const oTotalChapters = oBook ? oBook.chapters.length : 0;
        let oVerses = [];
        if (rightPaneBibleData && oBook) {
          const rpBook = rightPaneBibleData.find(b => b.abbrev === oBook.abbrev);
          if (rpBook && rpBook.chapters[oChapter - 1]) oVerses = rpBook.chapters[oChapter - 1];
        }
        if (!oVerses.length && bibleData && oBook) {
          const bk = bibleData.find(b => b.abbrev === oBook.abbrev);
          if (bk && bk.chapters[oChapter - 1]) oVerses = bk.chapters[oChapter - 1];
        }
        return (
          <OutlineModal
            verses={oVerses}
            bookName={oBookName}
            chapter={oChapter}
            totalChapters={oTotalChapters}
            onPrevChapter={() => { if (oChapter > 1) handleChapterSelect(oChapter - 1); }}
            onNextChapter={() => { if (oChapter < oTotalChapters) handleChapterSelect(oChapter + 1); }}
            isDarkMode={isDarkMode}
            isSepiaMode={isSepiaMode}
            kjvContentRef={kjvContentRef}
            primaryPaneRef={chapterContentRef}
            onClose={() => setShowOutlineModal(false)}
            precomputedOutline={outlinesData?.[oBook?.abbrev]?.[String(oChapter)]}
            suppressEscape={showBookNavModal}
            onNavigateRef={navigateToRefWithHighlight}
            onOpenStory={() => {
              setOutlineReturnArmed(true);
              setShowOutlineModal(false);
              loadStorytimeForCurrent();
              setStoryIntroTab('story');
              setShowSearchModal(true);
              setSearchStartRef('');
            }}
            onOpenIntro={() => {
              setOutlineReturnArmed(true);
              setShowOutlineModal(false);
              loadStorytimeForCurrent();
              setStoryIntroTab('intro');
              setShowSearchModal(true);
              setSearchStartRef('');
            }}
            onOpenCommentary={() => {
              const abbrev = oBook?.abbrev;
              if (!abbrev) return;
              setOutlineReturnArmed(true);
              const verses = getRightPaneChapterVerses(abbrev, oChapter);
              const raw = verses?.[0];
              const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
              setVerseModalData({
                verseLabel: `${oBookName} ${oChapter}:1`,
                verseText: verseStr,
                bookAbbrev: abbrev,
                chapter: oChapter,
                verseNumber: 1,
              });
              setShowOutlineModal(false);
            }}
            onOpenMemorize={() => {
              const abbrev = oBook?.abbrev;
              if (!abbrev) return;
              setOutlineReturnArmed(true);
              const chapterVerses = getRightPaneChapterVerses(abbrev, oChapter);
              const raw = chapterVerses?.[0];
              const verseStr = raw ? (typeof raw === 'string' ? raw : (raw?.text || raw?.verse || String(raw))) : '';
              setMemorizeModalData({
                verseLabel: `${oBookName} ${oChapter}:1`,
                verseText: verseStr,
                bookAbbrev: abbrev,
                chapter: oChapter,
                verseNumber: 1,
                bookName: oBookName,
                chapterVerses,
              });
              setShowOutlineModal(false);
            }}
          />
        );
      })()}

      {/* Bible Intro Modal — now merged into the Story/Intro tab in showSearchModal */}

      {/* Intro reference toast */}
      {introToast && (
        <div
          key={introToast.id}
          style={{
            position: 'fixed', top: 16, right: 16, zIndex: 20000,
            background: isDarkMode ? '#1e3a5f' : '#1d4ed8',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 10,
            fontSize: 14,
            fontWeight: 700,
            boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
            display: 'flex', alignItems: 'center', gap: 10,
            animation: 'introToastIn 0.2s ease',
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.8 }}>{introToast.label || 'Looking for'}</span>
          <span>{introToast.text}</span>
          <button
            onClick={() => { clearTimeout(introToastTimerRef.current); setIntroToast(null); }}
            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 15, opacity: 0.7, padding: '0 2px', lineHeight: 1 }}
          >×</button>
        </div>
      )}

      {/* TTS selection tooltip — hidden if no language is visible */}
      {ttsTooltip && TTS_TOOLTIP_LANGS.some(l => isTtsLangVisible(l.key)) && (
        <div
          id="bible-tts-tooltip"
          style={{
            position: 'fixed',
            left: Math.min(ttsTooltip.x, window.innerWidth - 220),
            top: Math.max(ttsTooltip.y - 48, 8),
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            background: '#1a1a2e',
            border: '1px solid #7ec8e3',
            borderRadius: 8,
            padding: '4px 6px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
            whiteSpace: 'nowrap',
          }}
        >
          {TTS_TOOLTIP_LANGS.filter(l => isTtsLangVisible(l.key)).map(l => (
            <button
              key={l.key}
              title={l.title}
              onMouseDown={(e) => { e.preventDefault(); speakSelectedText(ttsTooltip.text, l.lang); setTtsTooltip(null); }}
              style={{
                border: 'none', borderRadius: 6, cursor: 'pointer',
                padding: '4px 8px', fontSize: 12, fontWeight: 700,
                background: '#2a2a4a', color: '#eee',
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#7ec8e3'}
              onMouseLeave={e => e.currentTarget.style.background = '#2a2a4a'}
            >
              {l.label}
            </button>
          ))}
          {/* Gear / settings */}
          <button
            title="Choose visible languages"
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setTtsSettingsOpen(o => !o); }}
            style={{ border: 'none', background: 'none', color: '#888', cursor: 'pointer', fontSize: 13, padding: '4px 4px' }}
          >⚙</button>

          {/* Settings panel */}
          {ttsSettingsOpen && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, marginTop: 6,
              background: '#1a1a2e', border: '1px solid #7ec8e3', borderRadius: 10,
              padding: '12px 14px', boxShadow: '0 8px 28px rgba(0,0,0,0.6)', minWidth: 190, zIndex: 1,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ color: '#7ec8e3', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>TTS Buttons</span>
                <button onMouseDown={(e) => { e.preventDefault(); setTtsSettingsOpen(false); }} style={{ background: 'none', border: 'none', color: '#888', fontSize: 16, cursor: 'pointer' }}>×</button>
              </div>
              {/* Select all / Deselect all */}
              {(() => {
                const allVisible = TTS_TOOLTIP_LANGS.every(l => isTtsLangVisible(l.key));
                return (
                  <button
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const next = {};
                      TTS_TOOLTIP_LANGS.forEach(l => { next[l.key] = !allVisible; });
                      try { localStorage.setItem(TTS_TOOLTIP_STORAGE, JSON.stringify(next)); } catch {}
                      setTtsVisibleLangs(next);
                    }}
                    style={{ display: 'block', width: '100%', marginBottom: 8, padding: '4px 0', background: 'none', border: '1px solid #444', borderRadius: 5, color: '#aaa', fontSize: 11, cursor: 'pointer', textAlign: 'center' }}
                  >
                    {allVisible ? 'Deselect All' : 'Select All'}
                  </button>
                );
              })()}
              {TTS_TOOLTIP_LANGS.map(l => (
                <label key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', cursor: 'pointer', color: '#ddd', fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={isTtsLangVisible(l.key)}
                    onChange={() => toggleTtsLang(l.key)}
                    style={{ cursor: 'pointer', accentColor: '#7ec8e3' }}
                  />
                  {l.label} — {l.title}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
};

export default BibleApp;
