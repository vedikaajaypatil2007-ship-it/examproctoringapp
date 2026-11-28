import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Flag,
  SkipForward,
  Save,
  LogOut
} from 'lucide-react';
 
import { User } from '../App';
import { questions } from '../data/questions';
import { examService } from '../services/ExamService';
import {
  studentMonitoringService,
  StudentActivity
} from '../services/StudentMonitoringService';
import CameraFeed from './CameraFeed';
 
interface ExamPageProps {
  user: User;
  onSubmitExam: () => void;
  onLogout: () => void;
}
 
type QuestionStatus = 'unanswered' | 'answered' | 'skipped' | 'review';
 
const EXAM_DURATION = 3 * 60 * 60;
const SAVE_INTERVAL = 15000;
 
const ExamPage: React.FC<ExamPageProps> = ({
  user,
  onSubmitExam,
  onLogout
}) => {
  const [examQuestions] = useState(() => {
  const storageKey = `safeExamOrder_${user.studentId}`;

  const savedOrder = sessionStorage.getItem(storageKey);

  if (savedOrder) {
    try {
      const ids: number[] = JSON.parse(savedOrder);

      if (ids.length === questions.length) {
        const ordered = ids.map(id =>
          questions.find(q => q.id === id)
        );

        if (ordered.every(q => q !== undefined)) {
          return ordered;
        }
      }
    } catch {
      console.log('Creating a new question order');
    }
  }

  const shuffled = [...questions];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  sessionStorage.setItem(
    storageKey,
    JSON.stringify(shuffled.map(q => q.id))
  );

  return shuffled;
});

const totalQuestions = examQuestions.length;
 
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [questionStatuses, setQuestionStatuses] = useState<
    Record<number, QuestionStatus>
  >({});
  const [timeLeft, setTimeLeft] = useState(EXAM_DURATION);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [examWarnings, setExamWarnings] = useState<StudentActivity[]>([]);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
 
  const question = examQuestions[currentQuestion];
  const questionType = question?.type || 'mcq';
 
  // Timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onSubmitExam();
          return 0;
        }
 
        return prev - 1;
      });
    }, 1000);
 
    return () => window.clearInterval(timer);
  }, [onSubmitExam]);
 
  // Format Time
  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
 
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };
 
  // Monitoring Warnings
  useEffect(() => {
    if (!user.studentId) return;
 
    const updateWarnings = () => {
      try {
        const activities =
          studentMonitoringService.getStudentRecentActivities(
            user.studentId!,
            20
          );
 
        const warnings = activities.filter(
          activity =>
            activity.severity === 'high' ||
            activity.type === 'warning_received' ||
            activity.type === 'student_not_visible'
        );
 
        setExamWarnings(warnings);
      } catch (error) {
        console.error('Could not load monitoring activities:', error);
      }
    };
 
    updateWarnings();
 
    const interval = window.setInterval(updateWarnings, 3000);
 
    return () => window.clearInterval(interval);
  }, [user.studentId]);
 
  // Answer Handling
  const handleAnswer = (answer: string) => {
    setAnswers(prev => ({
      ...prev,
      [currentQuestion]: answer
    }));
 
    setQuestionStatuses(prev => ({
      ...prev,
      [currentQuestion]: 'answered'
    }));
  };
 
  // Multiple Select
  const handleMultipleSelect = (option: string) => {
    let currentSelected: string[] = [];
 
    try {
      currentSelected = answers[currentQuestion]
        ? JSON.parse(answers[currentQuestion])
        : [];
    } catch {
      currentSelected = [];
    }
 
    const updated = currentSelected.includes(option)
      ? currentSelected.filter(item => item !== option)
      : [...currentSelected, option];
 
    handleAnswer(JSON.stringify(updated));
  };
 
  // Match Pairs
  const handleMatchPair = (left: string, right: string) => {
    let existingPairs: Record<string, string> = {};
 
    try {
      existingPairs = answers[currentQuestion]
        ? JSON.parse(answers[currentQuestion])
        : {};
    } catch {
      existingPairs = {};
    }
 
    const updatedPairs = {
      ...existingPairs,
      [left]: right
    };
 
    handleAnswer(JSON.stringify(updatedPairs));
  };
 
  // Get Selected Options
  const getSelectedOptions = (): string[] => {
    if (!answers[currentQuestion]) return [];
 
    try {
      return JSON.parse(answers[currentQuestion]);
    } catch {
      return [];
    }
  };
 
  // Get Selected Pairs
  const getSelectedPairs = (): Record<string, string> => {
    if (!answers[currentQuestion]) return {};
 
    try {
      return JSON.parse(answers[currentQuestion]);
    } catch {
      return {};
    }
  };
 
  // Skip Question
  const handleSkip = () => {
    setQuestionStatuses(prev => ({
      ...prev,
      [currentQuestion]: 'skipped'
    }));
 
    setCurrentQuestion(prev =>
      Math.min(prev + 1, totalQuestions - 1)
    );
  };
 
  // Mark for Review
  const handleReview = () => {
    setQuestionStatuses(prev => ({
      ...prev,
      [currentQuestion]: 'review'
    }));
  };
 
  // Navigate to Question
  const goToQuestion = (index: number) => {
    if (index >= 0 && index < totalQuestions) {
      setCurrentQuestion(index);
    }
  };
 
  const handleNext = () => {
    goToQuestion(currentQuestion + 1);
  };
 
  const handlePrevious = () => {
    goToQuestion(currentQuestion - 1);
  };
 
  // Save Progress
  const saveProgress = useCallback(async () => {
    if (!user.studentId || isSaving) return;
 
    setIsSaving(true);
 
    try {
      await examService.saveProgress(user.studentId, {
        currentQuestion,
        answers,
        questionStatuses,
        timeRemaining: timeLeft,
        examStartTime: Date.now() - (EXAM_DURATION - timeLeft) * 1000
      });
 
      setLastSaved(new Date());
    } catch (error) {
      console.error('Error saving exam progress:', error);
    } finally {
      setIsSaving(false);
    }
  }, [
    user.studentId,
    currentQuestion,
    answers,
    questionStatuses,
    timeLeft,
    isSaving
  ]);
 
  // Auto Save
  useEffect(() => {
    const interval = window.setInterval(() => {
      saveProgress();
    }, SAVE_INTERVAL);
 
    return () => window.clearInterval(interval);
  }, [saveProgress]);
 
  // Submit Exam
  const handleSubmit = async () => {
    await saveProgress();
    setShowSubmitConfirmation(false);
    onSubmitExam();
  };
 
  // Status Counts
  const answeredCount = Object.values(questionStatuses).filter(
    status => status === 'answered'
  ).length;
 
  const skippedCount = Object.values(questionStatuses).filter(
    status => status === 'skipped'
  ).length;
 
  const reviewCount = Object.values(questionStatuses).filter(
    status => status === 'review'
  ).length;
 
  const unansweredCount = totalQuestions - answeredCount - skippedCount;
 
  // Question Status
  const statusOf = (index: number): QuestionStatus => {
    if (questionStatuses[index]) return questionStatuses[index];
 
    if (answers[index] !== undefined) return 'answered';
 
    return 'unanswered';
  };
 
  // Question Navigator Styling
  const getQuestionButtonClass = (index: number) => {
    const status = statusOf(index);
 
    if (index === currentQuestion) {
      return 'bg-purple-600 text-white ring-2 ring-purple-300';
    }
 
    switch (status) {
      case 'answered':
        return 'bg-green-500 text-white';
 
      case 'skipped':
        return 'bg-red-500 text-white';
 
      case 'review':
        return 'bg-yellow-400 text-gray-900';
 
      default:
        return 'bg-gray-200 text-gray-700 hover:bg-gray-300';
    }
  };
 
  return (
    <div className="min-h-screen bg-gray-100">
 
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
 
          <div>
            <h1 className="text-xl font-bold text-gray-800">
              Safe Examiner
            </h1>
 
            <p className="text-xs text-gray-500">
              Online Examination & Monitoring System
            </p>
          </div>
 
          <div className="flex items-center gap-4">
            <div
              className={`font-mono text-xl font-bold ${
                timeLeft < 300
                  ? 'text-red-600'
                  : 'text-purple-700'
              }`}
            >
              {formatTime(timeLeft)}
            </div>
 
            <button
              onClick={onLogout}
              className="flex items-center gap-2 text-gray-600 hover:text-red-600"
            >
              <LogOut size={18} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
 
        </div>
      </header>
 
      {/* Warnings */}
      {examWarnings.length > 0 && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3">
          <div className="max-w-7xl mx-auto">
 
            <div className="flex items-center gap-2 text-red-700 font-semibold">
              <AlertTriangle size={18} />
              Monitoring Alerts ({examWarnings.length})
            </div>
 
            <div className="mt-2 space-y-1">
              {examWarnings.slice(0, 3).map((warning, index) => (
                <div
                  key={`${warning.timestamp}-${index}`}
                  className="text-sm text-red-600"
                >
                  {warning.details || warning.type.replace(/_/g, ' ')}
                </div>
              ))}
            </div>
 
          </div>
        </div>
      )}
 
      {/* Main */}
      <main className="max-w-7xl mx-auto p-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
 
          {/* Question Section */}
          <div className="lg:col-span-2">
 
            {/* Question Card */}
            <div className="bg-white rounded-xl shadow-sm p-5 sm:p-6">
 
              {/* Question Header */}
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
 
                <div>
                  <span className="text-sm text-gray-500">
                    Question {currentQuestion + 1} of {totalQuestions}
                  </span>
 
                  <h2 className="text-lg font-semibold text-gray-800 mt-1">
                    {question?.category}
                  </h2>
                </div>
 
                <span className="px-3 py-1 rounded-full text-xs bg-purple-100 text-purple-700 font-semibold">
                  {questionType.replace(/_/g, ' ').toUpperCase()}
                </span>
              </div>
 
              {/* Question Text */}
              <div className="mb-6">
                <p className="text-base font-medium text-gray-800 leading-relaxed">
                  {question?.question}
                </p>
              </div>
 
              {/* MCQ */}
              {questionType === 'mcq' && (
                <div className="space-y-3">
                  {question.options.map((option, index) => {
                    const selected = answers[currentQuestion] === option;
 
                    return (
                      <button
                        key={index}
                        onClick={() => handleAnswer(option)}
                        className={`w-full text-left p-4 border rounded-lg transition ${
                          selected
                            ? 'border-purple-500 bg-purple-50'
                            : 'border-gray-200 hover:border-purple-300 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-7 h-7 rounded-full border flex items-center justify-center text-sm ${
                              selected
                                ? 'bg-purple-600 border-purple-600 text-white'
                                : 'border-gray-300 text-gray-500'
                            }`}
                          >
                            {String.fromCharCode(65 + index)}
                          </span>
 
                          <span className="text-gray-800">
                            {option}
                          </span>
                        </div>
                      </button>
                    );
})}
                </div>
              )}
 
              {/* Fill in the Blank */}
              {questionType === 'fill_blank' && (
                <div>
                  <input
                    type="text"
                    value={answers[currentQuestion] || ''}
                    onChange={event => handleAnswer(event.target.value)}
                    placeholder="Type your answer here..."
                    className="w-full border border-gray-300 rounded-lg p-4 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}
 
              {/* True / False */}
              {questionType === 'true_false' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {['True', 'False'].map(option => (
                    <button
                      key={option}
                      onClick={() => handleAnswer(option)}
                      className={`p-5 rounded-lg border text-center font-semibold ${
                        answers[currentQuestion] === option
                          ? 'border-purple-500 bg-purple-100 text-purple-700'
                          : 'border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
 
              {/* Multiple Select */}
              {questionType === 'multiple_select' && (
                <div className="space-y-3">
                  <p className="text-sm text-gray-500">
                    Select all correct answers.
                  </p>
 
                  {question.options.map((option, index) => {
                    const selected = getSelectedOptions().includes(option);
 
                    return (
                      <button
                        key={index}
                        onClick={() => handleMultipleSelect(option)}
                        className={`w-full text-left p-4 border rounded-lg ${
                          selected
                            ? 'border-purple-500 bg-purple-50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-5 h-5 border rounded flex items-center justify-center ${
                              selected
                                ? 'bg-purple-600 text-white'
                                : ''
                            }`}
                          >
                            {selected ? '✓' : ''}
                          </span>
 
                          {option}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
 
              {/* Match Pairs */}
              {questionType === 'match_pairs' && (
                <div className="space-y-4">
                  <p className="text-sm text-gray-500">
                    Match each item with the correct option.
                  </p>
 
                  {question.pairs?.map((pair, index) => {
                    const selectedPairs = getSelectedPairs();
 
                    return (
                      <div
                        key={index}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center border rounded-lg p-3"
                      >
                        <div className="font-medium text-gray-800">
                          {pair.left}
                        </div>
 
                        <select
                          value={selectedPairs[pair.left] || ''}
                          onChange={event =>
                            handleMatchPair(pair.left, event.target.value)
                          }
                          className="border border-gray-300 rounded-lg p-3 bg-white"
                        >
                          <option value="">Select match</option>
 
                          {question.pairs?.map((option, optionIndex) => (
                            <option
                              key={optionIndex}
                              value={option.right}
                            >
                              {option.right}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}
 
              {/* Question Navigation Buttons */}
              <div className="flex justify-between mt-8 pt-6 border-t">
 
                <button
                  onClick={handlePrevious}
                  disabled={currentQuestion === 0}
                  className="flex items-center gap-2 px-5 py-3 rounded-lg border disabled:opacity-40 hover:bg-gray-50"
                >
                  <ChevronLeft size={18} />
                  Previous
                </button>
 
                <button
                  onClick={handleNext}
                  disabled={currentQuestion === totalQuestions - 1}
                  className="flex items-center gap-2 px-5 py-3 rounded-lg bg-purple-600 text-white disabled:opacity-40 hover:bg-purple-700"
                >
                  Next
                  <ChevronRight size={18} />
                </button>
 
              </div>
 
              {/* Skip and Review */}
              <div className="flex flex-wrap gap-3 mt-4">
 
                <button
                  onClick={handleSkip}
                  className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50"
                >
                  <SkipForward size={18} />
                  Skip Question
                </button>
 
                <button
                  onClick={handleReview}
                  className="flex items-center gap-2 px-4 py-2 border border-yellow-400 text-yellow-700 rounded-lg bg-yellow-50 hover:bg-yellow-100"
                >
                  <Flag size={18} />
                  Mark for Review
                </button>
 
              </div>
 
              {/* Save Status */}
              <div className="mt-5 text-sm text-gray-500 flex items-center gap-2">
                <Save size={16} />
 
                {isSaving
                  ? 'Saving your progress...'
                  : lastSaved
                  ? `Last saved at ${lastSaved.toLocaleTimeString()}`
                  : 'Progress will be saved automatically'}
              </div>
 
            </div>
 
            {/* Submit Confirmation */}
            <section className="bg-white rounded-xl shadow-sm p-5 mt-6">
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
 
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">
                    Finish Your Examination
                  </h3>
 
                  <p className="text-sm text-gray-500">
                    Please review your answers before submitting.
                  </p>
                </div>
 
                <button
                  onClick={() => setShowSubmitConfirmation(true)}
                  className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg font-medium"
                >
                  Submit Exam
                </button>
 
              </div>
 
              {showSubmitConfirmation && (
                <div className="mt-5 p-4 border border-red-200 bg-red-50 rounded-lg">
 
                  <h4 className="font-semibold text-red-800">
                    Are you sure you want to submit?
                  </h4>
 
                  <p className="text-sm text-red-700 mt-2">
                    Once submitted, you cannot change your answers.
                  </p>
 
                  <div className="flex gap-3 mt-4">
 
                    <button
                      onClick={() => setShowSubmitConfirmation(false)}
                      className="px-4 py-2 border rounded-lg bg-white hover:bg-gray-100"
                    >
                      Cancel
                    </button>
 
                    <button
                      onClick={handleSubmit}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                    >
                      Confirm Submit
                    </button>
 
                  </div>
                </div>
              )}
            </section>
 
          </div>
 
          {/* Sidebar */}
          <aside className="space-y-5">
 
            {/* Student Information */}
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-3">
                Student Information
              </h3>
 
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-gray-500">Name:</span>{' '}
                  <span className="font-medium">{user.name}</span>
                </p>
 
                <p>
                  <span className="text-gray-500">Enrollment:</span>{' '}
                  <span className="font-medium">{user.enrollmentNo}</span>
                </p>
              </div>
            </div>
 
            {/* Camera Monitoring */}
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <Camera size={18} />
                Camera Monitoring
              </h3>
 
              <CameraFeed
                user={user}
                onCameraStatusChange={setCameraEnabled}
              />
 
              <div className="mt-3 flex items-center gap-2 text-sm">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    cameraEnabled
                      ? 'bg-green-500'
                      : 'bg-red-500'
                  }`}
                />
 
                <span
                  className={cameraEnabled
                    ? 'text-green-600'
                    : 'text-red-600'}
                >
                  {cameraEnabled
                    ? 'Camera Active'
                    : 'Camera Inactive'}
                </span>
              </div>
            </div>
 
            {/* Question Navigator */}
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-4">
                Question Navigator
              </h3>
 
              <div className="grid grid-cols-5 gap-2">
                {examQuestions.map((q, index) => (
                  <button
                    key={q.id}
                    onClick={() => goToQuestion(index)}
                    className={`h-10 rounded-lg text-sm font-medium ${getQuestionButtonClass(index)}`}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
 
              {/* Legend */}
              <div className="mt-5 space-y-2 text-xs">
 
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-green-500" />
                  Answered
                </div>
 
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-red-500" />
                  Skipped
                </div>
 
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-yellow-400" />
                  Marked for Review
                </div>
 
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-gray-200" />
                  Unanswered
                </div>
 
              </div>
            </div>
 
            {/* Progress */}
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-4">
                Exam Progress
              </h3>
 
              <div className="space-y-3 text-sm">
 
                <div className="flex justify-between">
                  <span>Answered</span>
                  <span className="font-semibold text-green-600">
                    {answeredCount}
                  </span>
                </div>
 
                <div className="flex justify-between">
                  <span>Skipped</span>
                  <span className="font-semibold text-red-600">
                    {skippedCount}
                  </span>
                </div>
 
                <div className="flex justify-between">
                  <span>Review</span>
                  <span className="font-semibold text-yellow-600">
                    {reviewCount}
                  </span>
                </div>
 
                <div className="flex justify-between">
                  <span>Unanswered</span>
                  <span className="font-semibold text-gray-600">
                    {unansweredCount}
                  </span>
                </div>
 
              </div>
 
              {/* Progress Bar */}
              <div className="mt-4 w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-purple-600 h-2 rounded-full transition-all"
                  style={{
                    width: `${(answeredCount / totalQuestions) * 100}%`
                  }}
                />
              </div>
 
              <p className="text-xs text-gray-500 mt-2 text-center">
                {answeredCount} of {totalQuestions} questions answered
              </p>
            </div>
 
            {/* Logout */}
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-800 text-white rounded-lg hover:bg-gray-900"
            >
              <LogOut size={18} />
              Logout
            </button>
 
          </aside>
 
        </div>
      </main>
 
    </div>
  );
};
 
export default ExamPage;

 