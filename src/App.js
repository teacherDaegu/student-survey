import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { Download, Copy, Users, FileText, CheckCircle, ArrowLeft, Link as LinkIcon } from 'lucide-react';

// --- Firebase Initialization ---
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'student-survey-app';

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('landing'); // 'landing', 'studentForm', 'teacherDashboard'
  const [studentName, setStudentName] = useState('');
  
  // Form State
  const [formData, setFormData] = useState({
    futureHope: '',
    personalProps: '',
    schoolProps: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Teacher State
  const [submissions, setSubmissions] = useState([]);
  const [linkInputName, setLinkInputName] = useState('');
  const [generatedLink, setGeneratedLink] = useState('');

  // 1. Firebase Auth Initialization
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth error:", error);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // 2. Route Handling (Check URL for ?student=Name or ?admin=true)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const student = params.get('student');
    const admin = params.get('admin');

    if (student) {
      setStudentName(student);
      setView('studentForm');
    } else if (admin === 'true') {
      setView('teacherDashboard');
    }
  }, []);

  // 3. Fetch Submissions (Teacher Dashboard)
  useEffect(() => {
    if (!user || view !== 'teacherDashboard') return;

    const submissionsRef = collection(db, 'artifacts', appId, 'public', 'data', 'survey_submissions');
    
    const unsubscribe = onSnapshot(submissionsRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      // Sort by timestamp descending
      data.sort((a, b) => b.timestamp - a.timestamp);
      setSubmissions(data);
    }, (error) => {
      console.error("Error fetching submissions:", error);
    });

    return () => unsubscribe();
  }, [user, view]);

  // Handlers
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user || !studentName.trim()) return;
    
    setIsSubmitting(true);
    try {
      // Use setDoc with student name as ID so if they submit again, it updates their record
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'survey_submissions', studentName);
      await setDoc(docRef, {
        studentName,
        futureHope: formData.futureHope,
        personalProps: formData.personalProps,
        schoolProps: formData.schoolProps,
        timestamp: Date.now(),
        submittedAt: new Date().toLocaleString('ko-KR')
      }, { merge: true });
      
      setSubmitSuccess(true);
    } catch (error) {
      console.error("Submission error:", error);
      alert("제출 중 오류가 발생했습니다. 다시 시도해주세요.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const generateStudentLink = () => {
    if (!linkInputName.trim()) return;
    // Create link based on current URL without query params
    const currentUrl = window.location.origin + window.location.pathname;
    const link = `${currentUrl}?student=${encodeURIComponent(linkInputName.trim())}`;
    setGeneratedLink(link);
  };

  const copyToClipboard = (text) => {
    // Fallback for iframe clipboard
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      alert('복사되었습니다!');
    } catch (err) {
      console.error('Failed to copy', err);
      alert('복사에 실패했습니다. 수동으로 복사해주세요.');
    }
    document.body.removeChild(textArea);
  };

  const downloadCSV = () => {
    if (submissions.length === 0) {
      alert("다운로드할 데이터가 없습니다.");
      return;
    }

    // CSV Header
    let csvContent = "이름,장래희망,필요한 소품(개인),필요한 소품(학교),제출시간\n";

    // Escape CSV fields
    const escapeCSV = (str) => {
      if (!str) return '""';
      return `"${str.toString().replace(/"/g, '""')}"`;
    };

    submissions.forEach(sub => {
      const row = [
        escapeCSV(sub.studentName),
        escapeCSV(sub.futureHope),
        escapeCSV(sub.personalProps),
        escapeCSV(sub.schoolProps),
        escapeCSV(sub.submittedAt)
      ].join(",");
      csvContent += row + "\n";
    });

    // Create a Blob and download
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `학생_데이터_수합_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!user) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>;
  }

  // --- RENDERING VIEWS ---

  // 1. Landing View (If no URL parameters)
  if (view === 'landing') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-blue-600 p-6 text-white text-center">
            <h1 className="text-2xl font-bold mb-2">학생 정보 수합 시스템</h1>
            <p className="text-blue-100">원하시는 메뉴를 선택하세요</p>
          </div>
          <div className="p-8 space-y-4">
            <button
              onClick={() => setView('teacherDashboard')}
              className="w-full flex items-center justify-center space-x-3 bg-blue-50 text-blue-700 p-4 rounded-xl hover:bg-blue-100 transition-colors border border-blue-200"
            >
              <Users size={24} />
              <span className="text-lg font-semibold">교사 관리 페이지 들어가기</span>
            </button>
            
            <div className="relative flex items-center py-4">
              <div className="flex-grow border-t border-gray-200"></div>
              <span className="flex-shrink-0 mx-4 text-gray-400">또는</span>
              <div className="flex-grow border-t border-gray-200"></div>
            </div>

            <div className="space-y-3">
              <label className="block text-sm font-medium text-gray-700">학생 이름으로 바로 접속하기 (테스트용)</label>
              <div className="flex space-x-2">
                <input
                  type="text"
                  placeholder="학생 이름 입력"
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && studentName && setView('studentForm')}
                />
                <button
                  onClick={() => studentName && setView('studentForm')}
                  className="bg-gray-800 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition"
                >
                  시작
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Student Form View
  if (view === 'studentForm') {
    if (submitSuccess) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center space-y-4">
            <div className="flex justify-center text-green-500 mb-4">
              <CheckCircle size={64} />
            </div>
            <h2 className="text-2xl font-bold text-gray-800">제출이 완료되었습니다!</h2>
            <p className="text-gray-600">입력하신 정보가 성공적으로 선생님께 전달되었습니다.</p>
            <p className="text-sm text-gray-500 mt-4">창을 닫으셔도 좋습니다.</p>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-blue-50 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
          <div className="bg-blue-600 px-6 py-8 sm:p-10 text-white relative">
            {/* Decoration */}
            <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-white opacity-10 rounded-full blur-xl"></div>
            <h1 className="text-3xl font-extrabold mb-2">안녕하세요, {studentName} 학생!</h1>
            <p className="text-blue-100 text-lg">아래의 3가지 질문에 꼼꼼하게 답해주세요.</p>
          </div>

          <form onSubmit={handleSubmit} className="px-6 py-8 sm:p-10 space-y-8">
            {/* Question 1 */}
            <div className="space-y-3">
              <label className="block text-lg font-bold text-gray-900">
                1. 장래희망은 무엇인가요?
              </label>
              <input
                type="text"
                name="futureHope"
                required
                value={formData.futureHope}
                onChange={handleInputChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-gray-800"
                placeholder="예) 선생님, 판사, 과학자 등"
              />
            </div>

            {/* Question 2 */}
            <div className="space-y-3">
              <label className="block text-lg font-bold text-gray-900">
                2. 필요한 소품(개인 준비)은 무엇인가요?
              </label>
              <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-100">
                💡 개인적으로 집에서 가져올 소품을 적어주세요. <br/>
                <span className="font-semibold text-red-500">필요 없으면 '없음'이라고 써 주세요.</span>
              </p>
              <textarea
                name="personalProps"
                required
                rows="2"
                value={formData.personalProps}
                onChange={handleInputChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-gray-800 resize-none"
                placeholder="예) 청진기 장난감, 노트북 (없음)"
              ></textarea>
            </div>

            {/* Question 3 */}
            <div className="space-y-3">
              <label className="block text-lg font-bold text-gray-900">
                3. 필요한 소품(학교 준비)은 무엇인가요?
              </label>
              <p className="text-sm text-gray-600 bg-blue-50 p-3 rounded-lg border border-blue-100">
                💡 '필요한 소품(학교 준비)'란 <b>판사봉, 지구본, 삼각플라스크, 실험복</b> 등 학교에 있는 물건이라서 학교에 빌려 사용할 수 있는 소품입니다.<br/>
                <span className="font-semibold text-red-500 mt-1 inline-block">필요 없으면 '없음'이라고 써 주세요.</span>
              </p>
              <textarea
                name="schoolProps"
                required
                rows="2"
                value={formData.schoolProps}
                onChange={handleInputChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-gray-800 resize-none"
                placeholder="예) 판사봉, 지구본 (없음)"
              ></textarea>
            </div>

            <div className="pt-4">
              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full flex items-center justify-center py-4 px-6 border border-transparent rounded-xl text-lg font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors shadow-lg ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
              >
                {isSubmitting ? '제출 중...' : '제출하기'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // 3. Teacher Dashboard View
  if (view === 'teacherDashboard') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {/* Header */}
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <button onClick={() => setView('landing')} className="text-gray-500 hover:text-gray-700">
                <ArrowLeft size={24} />
              </button>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center">
                <FileText className="mr-2 text-blue-600" />
                학생 데이터 수합 현황
              </h1>
            </div>
            <button
              onClick={downloadCSV}
              className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition shadow-sm font-medium"
            >
              <Download size={18} className="mr-2" />
              구글 시트용 CSV 다운로드
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row gap-8">
          
          {/* Left Column: Link Generator */}
          <div className="w-full md:w-1/3 space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <LinkIcon size={20} className="mr-2 text-blue-500" />
                개별 학생 링크 만들기
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">학생 이름</label>
                  <input
                    type="text"
                    value={linkInputName}
                    onChange={(e) => setLinkInputName(e.target.value)}
                    placeholder="예: 홍길동"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 outline-none"
                    onKeyDown={(e) => e.key === 'Enter' && generateStudentLink()}
                  />
                </div>
                <button
                  onClick={generateStudentLink}
                  className="w-full bg-blue-100 text-blue-700 font-semibold py-2 rounded-lg hover:bg-blue-200 transition"
                >
                  링크 생성
                </button>

                {generatedLink && (
                  <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200 break-all space-y-3">
                    <p className="text-xs text-gray-500 font-mono">{generatedLink}</p>
                    <button
                      onClick={() => copyToClipboard(generatedLink)}
                      className="w-full flex items-center justify-center px-3 py-2 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      <Copy size={16} className="mr-2" />
                      링크 복사하기
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100">
              <h3 className="font-bold text-blue-800 mb-2">선생님 안내사항</h3>
              <ul className="text-sm text-blue-700 space-y-2 list-disc list-inside">
                <li>학생 이름을 입력하고 <b>링크 생성</b>을 누르면 학생 전용 설문지 주소가 만들어집니다.</li>
                <li>생성된 주소를 학생에게 카카오톡 등으로 전달해 주세요.</li>
                <li>학생이 제출하면 우측 표에 <b>실시간으로 업데이트</b> 됩니다.</li>
                <li>우측 상단의 <b>CSV 다운로드</b> 버튼을 누르면 구글 시트에서 열 수 있는 파일로 저장됩니다.</li>
              </ul>
            </div>
          </div>

          {/* Right Column: Data Table */}
          <div className="w-full md:w-2/3 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-200 flex justify-between items-center bg-gray-50">
              <h2 className="text-lg font-bold text-gray-900">제출된 데이터 ({submissions.length}명)</h2>
            </div>
            
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-100">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider w-24">이름</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">장래희망</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">개인 준비 소품</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">학교 준비 소품</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">제출 시간</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {submissions.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="px-6 py-12 text-center text-gray-500">
                        아직 제출한 학생이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    submissions.map((sub) => (
                      <tr key={sub.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900">
                          {sub.studentName}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-700">
                          {sub.futureHope}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-700 break-words max-w-xs">
                          {sub.personalProps}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-700 break-words max-w-xs">
                          {sub.schoolProps}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                          {sub.submittedAt}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </main>
      </div>
    );
  }

  return null;
}