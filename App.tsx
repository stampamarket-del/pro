
// FIX: This file was missing. Added a complete React application structure.
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import * as api from './services/apiService';
import { analyzeReceipt, ReceiptDetails } from './services/geminiService';
import type { User, RechargeRequest, Feedback, FeedbackType, CompanyInfo, ScheduledEmail, Geofence } from './types';
import {
  LineChart, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Line, Bar, ResponsiveContainer
} from 'recharts';

// Let TypeScript know about the QR scanner library loaded via script tag
declare var Html5Qrcode: any;

// Helper to calculate distance between two coordinates in meters
function getDistanceFromLatLonInM(lat1: number, lon1: number, lat2: number, lon2: number) {
  var R = 6371e3; // Radius of the earth in m
  var dLat = deg2rad(lat2-lat1);
  var dLon = deg2rad(lon2-lon1); 
  var a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * 
    Math.sin(dLon/2) * Math.sin(dLon/2)
    ; 
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); 
  var d = R * c; // Distance in m
  return d;
}

function deg2rad(deg: number) {
  return deg * (Math.PI/180)
}

// --- Notification Component ---
const NotificationToast = ({ message, onClose }: { message: string, onClose: () => void }) => {
    useEffect(() => {
        const timer = setTimeout(onClose, 5000); // Auto hide after 5 seconds
        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <div style={styles.notificationToast}>
            <div style={{ marginRight: '1rem' }}>{message}</div>
            <button onClick={onClose} style={styles.notificationClose}>&times;</button>
        </div>
    );
};

// --- Main App Component ---
const App = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkUserAndCompany = async () => {
      setLoading(true);
      const user = await api.getCurrentUser();
      const info = await api.getCompanyInfo();
      setCurrentUser(user);
      setCompanyInfo(info);
      setLoading(false);
    };
    checkUserAndCompany();
  }, []);
  
  const handleLoginSuccess = useCallback((user: User) => {
    setCurrentUser(user);
  }, []);

  const handleLogout = useCallback(async () => {
    await api.logout();
    setCurrentUser(null);
  }, []);
  
  const handleCompanyInfoUpdate = useCallback(async (newInfo: CompanyInfo) => {
    await api.saveCompanyInfo(newInfo);
    setCompanyInfo(newInfo);
  }, []);

  const handleUserUpdate = useCallback((user: User) => {
    setCurrentUser(user);
  }, []);

  if (loading || !companyInfo) {
    return <div style={styles.container}>Caricamento...</div>;
  }

  if (!currentUser) {
    return <AuthPage onLoginSuccess={handleLoginSuccess} companyInfo={companyInfo} />;
  }

  if (currentUser.id === 'admin-001') {
    return <AdminDashboard 
              user={currentUser} 
              onLogout={handleLogout} 
              companyInfo={companyInfo}
              onCompanyInfoUpdate={handleCompanyInfoUpdate}
            />;
  }

  return <UserDashboard user={currentUser} onLogout={handleLogout} companyInfo={companyInfo} onUserUpdate={handleUserUpdate} />;
};

// --- Authentication Page ---
const AuthPage = ({ onLoginSuccess, companyInfo }: { onLoginSuccess: (user: User) => void, companyInfo: CompanyInfo }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      let user;
      if (isLogin) {
        user = await api.login(email, password);
      } else {
        user = await api.register({ email, password, firstName, lastName, phone });
      }
      onLoginSuccess(user);
    } catch (err: any) {
      setError(err.message || 'Si è verificato un errore.');
    }
  };

  const handleAdminLogin = async () => {
    setError('');
    try {
        const adminUser = await api.login('admin@pro.com', 'admin');
        onLoginSuccess(adminUser);
    } catch (err: any) {
        setError(err.message || 'Errore durante il login come amministratore.');
    }
  };


  return (
    <div style={{...styles.container, color: '#111827'}}>
      {companyInfo.logo && <img src={companyInfo.logo} alt="Logo Azienda" style={styles.authLogo} />}
      <h1 style={styles.header}>{isLogin ? 'Accedi' : 'Registrati'}</h1>
      <form onSubmit={handleSubmit} style={styles.form}>
        {error && <p style={{ color: 'red' }}>{error}</p>}
        {!isLogin && (
          <>
            <input type="text" placeholder="Nome" value={firstName} onChange={e => setFirstName(e.target.value)} required style={styles.input} />
            <input type="text" placeholder="Cognome" value={lastName} onChange={e => setLastName(e.target.value)} required style={styles.input} />
            <input type="tel" placeholder="Telefono" value={phone} onChange={e => setPhone(e.target.value)} required style={styles.input} />
          </>
        )}
        <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required style={styles.input} />
        <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required style={styles.input} />
        <button type="submit" style={styles.button}>{isLogin ? 'Accedi' : 'Registrati'}</button>
      </form>
       <button type="button" onClick={handleAdminLogin} style={{...styles.button, backgroundColor: '#6b7280', marginTop: '0.5rem', width: '100%'}}>
          Accedi come Amministratore
      </button>
      <button onClick={() => setIsLogin(!isLogin)} style={styles.linkButton}>
        {isLogin ? 'Non hai un account? Registrati' : 'Hai già un account? Accedi'}
      </button>
    </div>
  );
};

// --- QR Code Modal Component ---
const QrCodeModal = ({ user, onClose }: { user: User; onClose: () => void }) => {
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(user.id)}&bgcolor=ffffff&color=111827&qzone=1`;

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
        <h3 style={styles.modalHeader}>Scansiona per Verifica</h3>
        <img src={qrCodeUrl} alt="QR Code Utente Ingrandito" style={styles.modalQrCode} />
        <p style={styles.modalText}>{user.firstName} {user.lastName}</p>
        <p style={styles.modalSubText}>ID Utente: {user.id}</p>
        <button onClick={onClose} style={{...styles.button, marginTop: '1.5rem', width: '100%'}}>Chiudi</button>
      </div>
    </div>
  );
};


// --- Digital Card Component ---
const DigitalCard = ({ user, onClick, companyInfo }: { user: User; onClick: () => void; companyInfo: CompanyInfo }) => {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = ((y - centerY) / centerY) * -10; // Max rotation 10deg
      const rotateY = ((x - centerX) / centerX) * 10; // Max rotation 10deg

      card.style.setProperty('--mouse-x', `${x}px`);
      card.style.setProperty('--mouse-y', `${y}px`);
      card.style.setProperty('--rotate-x', `${rotateY}deg`);
      card.style.setProperty('--rotate-y', `${rotateX}deg`);
    };

    const handleMouseLeave = () => {
      card.style.setProperty('--rotate-x', '0deg');
      card.style.setProperty('--rotate-y', '0deg');
    };

    card.addEventListener('mousemove', handleMouseMove);
    card.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      card.removeEventListener('mousemove', handleMouseMove);
      card.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  const formatCardNumber = (userId: string) => {
    const numericId = userId.replace(/\D/g, '').slice(0, 16).padEnd(16, '0');
    return numericId.replace(/(\d{4})/g, '$1 ').trim();
  };
  
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(user.id)}&bgcolor=1f2937&color=ffffff&qzone=1`;
  const credit = Math.floor(user.points / 100) * 5;

  return (
    <div style={styles.digitalCardWrapper} onClick={onClick} title="Clicca per mostrare il QR Code">
      <div ref={cardRef} style={{...styles.digitalCard, cursor: 'pointer'}}>
        <div style={styles.digitalCardContent}>
          <div style={styles.cardHeader}>
             {companyInfo.logo ? (
              <img src={companyInfo.logo} alt={`Logo ${companyInfo.name}`} style={styles.cardLogoImage} />
            ) : (
              <span style={styles.cardLogo}>{companyInfo.name}</span>
            )}
            <div style={styles.cardChip}></div>
          </div>
          <div style={styles.cardBody}>
            <img src={qrCodeUrl} alt="QR Code Utente" style={styles.qrCode} />
            <div style={styles.pointsBalance}>
              <div>
                <span style={styles.pointsValue}>{user.points}</span>
                <span style={styles.pointsLabel}>Punti</span>
              </div>
              <div style={styles.creditBalance}>
                <span style={styles.creditValue}>€{credit.toFixed(2)}</span>
                <span style={styles.creditLabel}>Credito</span>
              </div>
            </div>
          </div>
          <div style={styles.cardFooter}>
            <span style={styles.cardNumber}>{formatCardNumber(user.id)}</span>
            <span style={styles.cardHolder}>{user.firstName} {user.lastName}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const WalletPass = ({ user, companyInfo, onClose }: { user: User, companyInfo: CompanyInfo, onClose: () => void }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isLoading, setIsLoading] = useState(true);

    const formatCardNumber = (userId: string) => {
        const numericId = userId.replace(/\D/g, '').slice(0, 16).padEnd(16, '0');
        return numericId.replace(/(\d{4})/g, '$1 ').trim();
    };

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        const width = 700;
        const height = 440;
        canvas.width = width;
        canvas.height = height;

        const drawCard = (logoImage: HTMLImageElement | null, qrImage: HTMLImageElement) => {
            // Background - Premium Dark Gradient
            const gradient = ctx.createLinearGradient(0, 0, width, height);
            gradient.addColorStop(0, '#111827');
            gradient.addColorStop(1, '#000000');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, width, height);

            // Subtle Mesh Pattern
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
            ctx.lineWidth = 1;
            // Diagonals
            for(let i = -width; i < width * 2; i += 15) {
                ctx.beginPath();
                ctx.moveTo(i, 0);
                ctx.lineTo(i + height, height);
                ctx.stroke();
            }
             // Cross diagonals
             for(let i = -width; i < width * 2; i += 15) {
                ctx.beginPath();
                ctx.moveTo(i, height);
                ctx.lineTo(i + height, 0);
                ctx.stroke();
            }
            ctx.restore();

            // Header
            if (logoImage) {
                const logoHeight = 80;
                const logoWidth = (logoImage.width / logoImage.height) * logoHeight;
                ctx.drawImage(logoImage, 40, 40, logoWidth, logoHeight);
            } else {
                ctx.fillStyle = '#E5E7EB';
                ctx.font = 'bold 36px monospace';
                ctx.fillText(companyInfo.name, 40, 90);
            }

            // Chip
            const chipGradient = ctx.createLinearGradient(600, 50, 680, 110);
            chipGradient.addColorStop(0, '#d4af37');
            chipGradient.addColorStop(1, '#b28a2a');
            ctx.fillStyle = chipGradient;
            ctx.fillRect(600, 50, 60, 45);
            // Chip Border
            ctx.strokeStyle = '#8a6d20';
            ctx.lineWidth = 1;
            ctx.strokeRect(600, 50, 60, 45);


            // Body
            const qrSize = 160;
            ctx.fillStyle = '#fff';
            ctx.fillRect(40, 150, qrSize + 10, qrSize + 10); // White background for QR
            ctx.drawImage(qrImage, 45, 155, qrSize, qrSize);

            // Points
            ctx.fillStyle = '#9CA3AF';
            ctx.font = '28px uppercase Arial';
            ctx.textAlign = 'right';
            ctx.fillText('Punti', width - 40, 190);
            ctx.fillStyle = '#E5E7EB';
            ctx.font = 'bold 80px Arial';
            ctx.fillText(String(user.points), width - 40, 270);
            
            // Footer
            ctx.textAlign = 'left';
            ctx.fillStyle = '#E5E7EB';
            ctx.font = '32px monospace';
            ctx.fillText(formatCardNumber(user.id), 40, height - 50);

            ctx.textAlign = 'right';
            ctx.font = '32px uppercase Arial';
            ctx.fillText(`${user.firstName} ${user.lastName}`, width - 40, height - 50);
            
            setIsLoading(false);
        };

        const qrImage = new Image();
        qrImage.crossOrigin = 'Anonymous';
        qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(user.id)}&bgcolor=ffffff&color=1f2937&qzone=1`;

        if (companyInfo.logo) {
            const logoImage = new Image();
            logoImage.crossOrigin = 'Anonymous';
            logoImage.src = companyInfo.logo;
            Promise.all([
                new Promise(res => logoImage.onload = res),
                new Promise(res => qrImage.onload = res)
            ]).then(() => drawCard(logoImage, qrImage));
        } else {
             qrImage.onload = () => drawCard(null, qrImage);
        }

    }, [user, companyInfo]);

    const handleDownload = () => {
        const canvas = canvasRef.current;
        if (canvas) {
            const link = document.createElement('a');
            link.download = `carta-fedelta-${user.firstName.toLowerCase()}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        }
    };

    return (
        <div style={styles.modalOverlay} onClick={onClose}>
            <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
                <h3 style={styles.modalHeader}>Salva Carta nel Wallet</h3>
                <p style={{...styles.modalSubText, textAlign: 'center', marginBottom: '1.5rem'}}>Scarica questa immagine e salvala nelle tue foto per un accesso rapido.</p>
                <div style={{ display: isLoading ? 'block' : 'none', textAlign: 'center' }}>Caricamento immagine card...</div>
                <canvas ref={canvasRef} style={{ width: '100%', borderRadius: '8px', display: isLoading ? 'none' : 'block', boxShadow: '0 4px 6px rgba(0,0,0,0.3)' }} />
                 <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                    <button onClick={onClose} style={{...styles.button, backgroundColor: '#6b7280', flex: 1}}>Annulla</button>
                    <button onClick={handleDownload} disabled={isLoading} style={{...styles.button, flex: 1}}>
                        {isLoading ? 'Sto generando...' : 'Scarica Immagine Carta'}
                    </button>
                </div>
            </div>
        </div>
    );
};

// --- Point History View ---
const PointHistoryView = ({ history, isLoading }: { history: RechargeRequest[], isLoading: boolean }) => {
    return (
        <div style={{...styles.card, color: '#111827'}}>
            <h3>Storico Punti</h3>
            {isLoading ? (
                <p>Caricamento storico...</p>
            ) : history.length === 0 ? (
                <p>Non hai ancora uno storico punti. Carica uno scontrino per iniziare!</p>
            ) : (
                <ul style={styles.historyList}>
                    {history.map(item => (
                        <li key={item.id} style={styles.historyListItem}>
                            <div style={styles.historyItemDetails}>
                                <span style={styles.historyItemDescription}>Punti da scontrino</span>
                                <span style={styles.historyItemDate}>
                                    {new Date(item.processedAt!).toLocaleDateString('it-IT', { day: '2-digit', month: 'long', year: 'numeric' })}
                                </span>
                            </div>
                            <div style={styles.historyItemPoints}>
                                +{item.pointsAwarded}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};


// --- User Dashboard ---
const UserDashboard = ({ user, onLogout, companyInfo, onUserUpdate }: { user: User, onLogout: () => void, companyInfo: CompanyInfo, onUserUpdate: (user: User) => void }) => {
  const [view, setView] = useState<'home' | 'recharge' | 'feedback' | 'history' | 'qrscanner'>('home');
  const [isQrModalVisible, setIsQrModalVisible] = useState(false);
  const [isWalletModalVisible, setIsWalletModalVisible] = useState(false);
  const [pointHistory, setPointHistory] = useState<RechargeRequest[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [geofence, setGeofence] = useState<Geofence | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 13) return 'Buongiorno';
    if (hour >= 13 && hour < 18) return 'Buon pomeriggio';
    return 'Buonasera';
  }, []);

  useEffect(() => {
    if (view === 'history') {
        const fetchHistory = async () => {
            setIsLoadingHistory(true);
            try {
                const allRecharges = await api.getRecharges();
                const userHistory = allRecharges
                    .filter(r => r.userId === user.id && r.status === 'approved' && r.processedAt)
                    .sort((a, b) => new Date(b.processedAt!).getTime() - new Date(a.processedAt!).getTime());
                setPointHistory(userHistory);
            } catch (error) {
                console.error("Impossibile caricare lo storico punti:", error);
            } finally {
                setIsLoadingHistory(false);
            }
        };
        fetchHistory();
    }
  }, [view, user.id]);

  useEffect(() => {
    const initGeofence = async () => {
      const g = await api.getGeofence();
      setGeofence(g);
    };
    initGeofence();
  }, []);

  useEffect(() => {
    if (!geofence) return;

    // Avoid annoying prompts if already notified this session
    const hasNotified = sessionStorage.getItem(`notified_geofence_${geofence.id}`);
    if (hasNotified) return;

    if (!('geolocation' in navigator)) return;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const dist = getDistanceFromLatLonInM(
          position.coords.latitude,
          position.coords.longitude,
          geofence.latitude,
          geofence.longitude
        );
        
        if (dist <= geofence.radius) {
           setNotification(geofence.message);
           sessionStorage.setItem(`notified_geofence_${geofence.id}`, 'true');
           navigator.geolocation.clearWatch(watchId); // Stop watching once triggered
        }
      },
      (err) => {
        console.warn("Geolocation error:", err);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [geofence]);

  const handleShowQrCode = useCallback(() => {
    setIsQrModalVisible(true);
  }, []);

  const handleCloseQrCode = useCallback(() => {
    setIsQrModalVisible(false);
  }, []);

  return (
    <div style={styles.container}>
      <header style={styles.dashboardHeader}>
        <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
          {companyInfo.logo && <img src={companyInfo.logo} alt="Logo Azienda" style={styles.headerLogo} />}
          <h2 style={{color: '#E5E7EB', margin: 0}}>{greeting}, {user.firstName}!</h2>
        </div>
        <button onClick={onLogout} style={styles.button}>Esci</button>
      </header>
      <nav style={styles.nav}>
          <button onClick={() => setView('home')} style={view === 'home' ? {...styles.userNavButton, ...styles.userNavButtonActive} : styles.userNavButton}>Home</button>
          <button onClick={() => setView('recharge')} style={view === 'recharge' ? {...styles.userNavButton, ...styles.userNavButtonActive} : styles.userNavButton}>Ricarica Punti</button>
          <button onClick={() => setView('history')} style={view === 'history' ? {...styles.userNavButton, ...styles.userNavButtonActive} : styles.userNavButton}>Storico Punti</button>
          <button onClick={() => setView('qrscanner')} style={view === 'qrscanner' ? {...styles.userNavButton, ...styles.userNavButtonActive} : styles.userNavButton}>Scansiona QR</button>
          <button onClick={() => setIsWalletModalVisible(true)} style={styles.userNavButton}>Salva nel Wallet</button>
          <button onClick={() => setView('feedback')} style={view === 'feedback' ? {...styles.userNavButton, ...styles.userNavButtonActive} : styles.userNavButton}>Invia Feedback</button>
      </nav>
      <main>
        {view === 'recharge' && <RechargeForm user={user} onRechargeSuccess={onUserUpdate} />}
        {view === 'feedback' && <FeedbackForm user={user} />}
        {view === 'home' && <DigitalCard user={user} onClick={handleShowQrCode} companyInfo={companyInfo} />}
        {view === 'history' && <PointHistoryView history={pointHistory} isLoading={isLoadingHistory} />}
        {view === 'qrscanner' && <QrScannerView onClose={() => setView('home')} />}
      </main>
      {isQrModalVisible && <QrCodeModal user={user} onClose={handleCloseQrCode} />}
      {isWalletModalVisible && <WalletPass user={user} companyInfo={companyInfo} onClose={() => setIsWalletModalVisible(false)} />}
      {notification && <NotificationToast message={notification} onClose={() => setNotification(null)} />}
    </div>
  );
};

// --- Recharge Form ---
const RechargeForm = ({ user, onRechargeSuccess }: { user: User, onRechargeSuccess: (user: User) => void }) => {
    const [receiptImage, setReceiptImage] = useState<string | null>(null);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [analysisResult, setAnalysisResult] = useState<ReceiptDetails | null>(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);
    
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                const result = reader.result as string;
                setReceiptImage(result);
                handleAnalyze(result);
            };
            reader.readAsDataURL(file);
        }
    };
    
    const handleAnalyze = async (base64Image: string) => {
        setIsAnalyzing(true);
        setError('');
        setAnalysisResult(null);
        try {
            const result = await analyzeReceipt(base64Image);
            setAnalysisResult(result);
        } catch (err: any) {
            setError(err.message || "Impossibile analizzare lo scontrino.");
        } finally {
            setIsAnalyzing(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!receiptImage || !analysisResult) return;
        
        setError('');
        setSuccess('');
        try {
            const isDuplicate = await api.isReceiptDuplicate(
                analysisResult.number,
                analysisResult.date,
                analysisResult.time,
                analysisResult.amount
            );

            if (isDuplicate) {
                setError("Scontrino già utilizzato.");
                return;
            }

            const points = Math.floor(parseFloat(analysisResult.amount));
            
            await api.saveRecharge({
                userId: user.id,
                receiptImage,
                status: 'approved',
                pointsAwarded: points,
                receiptDate: analysisResult.date,
                receiptTime: analysisResult.time,
                receiptNumber: analysisResult.number,
            });

            const updatedUser = { ...user, points: user.points + points };
            onRechargeSuccess(updatedUser);

            setSuccess(`Approvazione automatica riuscita! ${points} punti sono stati aggiunti.`);
            setReceiptImage(null);
            setAnalysisResult(null);
            if(fileInputRef.current) fileInputRef.current.value = "";
        } catch (err: any)
{
            setError(err.message || 'Impossibile inviare la richiesta.');
        }
    };
    
    return (
        <div style={{...styles.card, color: '#111827'}}>
            <h3>Carica Scontrino</h3>
            <p>Carica uno scontrino per guadagnare punti. Useremo l'IA per analizzarlo per te.</p>
            {error && <p style={{ color: 'red' }}>{error}</p>}
            {success && <p style={{ color: 'green' }}>{success}</p>}
            <input type="file" accept="image/*" onChange={handleFileChange} ref={fileInputRef} style={styles.input} />
            {isAnalyzing && <p>Analisi scontrino con Gemini in corso...</p>}
            {analysisResult && (
                <form onSubmit={handleSubmit} style={styles.form}>
                    <h4>Risultati Analisi (Conferma i dati):</h4>
                    <p>Importo: {analysisResult.amount}</p>
                    <p>Data: {analysisResult.date}</p>
                    <p>Ora: {analysisResult.time || 'N/D'}</p>
                    <p>N° Scontrino: {analysisResult.number || 'N/D'}</p>
                    <button type="submit" style={styles.button}>Conferma e Invia per {Math.floor(parseFloat(analysisResult.amount))} punti</button>
                </form>
            )}
        </div>
    );
};

// --- Feedback Form ---
const FeedbackForm = ({ user }: { user: User }) => {
    const [type, setType] = useState<FeedbackType>('general');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        try {
            await api.saveFeedback({
                userId: user.id,
                type,
                message,
            });
            setSuccess('Grazie per il tuo feedback!');
            setMessage('');
            setType('general');
        } catch (err: any) {
            setError(err.message || 'Impossibile inviare il feedback.');
        }
    };
    
    return (
        <div style={{...styles.card, color: '#111827'}}>
            <h3>Invia Feedback</h3>
            {error && <p style={{ color: 'red' }}>{error}</p>}
            {success && <p style={{ color: 'green' }}>{success}</p>}
            <form onSubmit={handleSubmit} style={styles.form}>
                <select value={type} onChange={e => setType(e.target.value as FeedbackType)} style={styles.input}>
                    <option value="general">Generale</option>
                    <option value="suggestion">Suggerimento</option>
                    <option value="bug">Segnalazione Bug</option>
                </select>
                <textarea
                    placeholder="Il tuo messaggio..."
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    required
                    style={{...styles.input, height: '100px', resize: 'vertical'}}
                />
                <button type="submit" style={styles.button}>Invia</button>
            </form>
        </div>
    );
};

// --- Admin Dashboard Components ---

const AddCustomerModal = ({ onClose, onCustomerAdded }: { onClose: () => void, onCustomerAdded: () => void }) => {
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsSaving(true);
        try {
            await api.adminAddUser(formData);
            alert('Cliente aggiunto con successo!');
            onCustomerAdded();
            onClose();
        } catch (err: any) {
            setError(err.message || 'Si è verificato un errore.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div style={styles.modalOverlay} onClick={onClose}>
            <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
                <h3 style={styles.modalHeader}>Aggiungi Nuovo Cliente</h3>
                <form onSubmit={handleSubmit} style={styles.form}>
                    {error && <p style={{ color: 'red', marginBottom: '1rem' }}>{error}</p>}
                    <input type="text" name="firstName" placeholder="Nome" value={formData.firstName} onChange={handleChange} required style={styles.input} />
                    <input type="text" name="lastName" placeholder="Cognome" value={formData.lastName} onChange={handleChange} required style={styles.input} />
                    <input type="email" name="email" placeholder="Email" value={formData.email} onChange={handleChange} required style={styles.input} />
                    <input type="tel" name="phone" placeholder="Telefono" value={formData.phone} onChange={handleChange} required style={styles.input} />
                    <input type="password" name="password" placeholder="Password Temporanea" value={formData.password} onChange={handleChange} required style={styles.input} />
                    <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                        <button type="button" onClick={onClose} style={{...styles.button, backgroundColor: '#6b7280', flex: 1}}>Annulla</button>
                        <button type="submit" disabled={isSaving} style={{...styles.button, flex: 1}}>
                            {isSaving ? 'Salvataggio...' : 'Salva Cliente'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

// FIX: Moved StatCard and ChartContainer before DashboardView to fix reference errors.
const StatCard = ({ title, value }: { title: string; value: string | number }) => (
    <div style={styles.statCard}>
        <h4 style={styles.statCardTitle}>{title}</h4>
        <p style={styles.statCardValue}>{value}</p>
    </div>
);

// FIX: Make children prop optional to handle cases where it might not be provided.
const ChartContainer = ({ title, children }: { title: string, children?: React.ReactNode }) => (
    <div style={{ ...styles.card, color: '#111827', gridColumn: 'span 2' }}>
        <h3 style={{ marginBottom: '1.5rem', textAlign: 'center' }}>{title}</h3>
        <div style={{ height: '300px' }}>
            {children}
        </div>
    </div>
);


const DashboardView = ({ users, recharges }: { users: User[], recharges: RechargeRequest[] }) => {
    const stats = useMemo(() => {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1)); // Monday as start of week
        startOfWeek.setHours(0, 0, 0, 0);

        const pointsThisMonth = recharges
            .filter(r => r.status === 'approved' && r.processedAt && new Date(r.processedAt) >= startOfMonth)
            .reduce((sum, r) => sum + (r.pointsAwarded || 0), 0);

        const newCustomersThisWeek = users.filter(u => new Date(u.registeredAt) >= startOfWeek).length;

        const totalPointsAwarded = users.reduce((sum, u) => sum + u.points, 0);
        const pendingRecharges = recharges.filter(r => r.status === 'pending');

        return {
            totalCustomers: users.length,
            pendingRequests: pendingRecharges.length,
            totalPoints: totalPointsAwarded,
            pointsThisMonth,
            newCustomersThisWeek,
        };
    }, [users, recharges]);

    const chartData = useMemo(() => {
        // New Customers (Last 7 Days)
        const last7Days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - i);
            return d;
        }).reverse();

        const newCustomersData = last7Days.map(day => {
            const dayString = day.toLocaleDateString('it-IT', { weekday: 'short' });
            const count = users.filter(u => {
                const regDate = new Date(u.registeredAt);
                return regDate.getFullYear() === day.getFullYear() &&
                       regDate.getMonth() === day.getMonth() &&
                       regDate.getDate() === day.getDate();
            }).length;
            return { name: dayString, clienti: count };
        });

        // Points History (Last 6 Months)
        const last6Months = Array.from({ length: 6 }, (_, i) => {
            const d = new Date();
            d.setMonth(d.getMonth() - i);
            return d;
        }).reverse();
        
        const pointsHistoryData = last6Months.map(month => {
            const monthString = month.toLocaleDateString('it-IT', { month: 'short' });
            const points = recharges
                .filter(r => r.status === 'approved' && r.processedAt && new Date(r.processedAt).getMonth() === month.getMonth() && new Date(r.processedAt).getFullYear() === month.getFullYear())
                .reduce((sum, r) => sum + (r.pointsAwarded || 0), 0);
            return { name: monthString, punti: points };
        });

        return { newCustomersData, pointsHistoryData };

    }, [users, recharges]);

    return (
        <div style={styles.dashboardGrid}>
            <StatCard title="Clienti Totali" value={stats.totalCustomers} />
            <StatCard title="Richieste in Attesa" value={stats.pendingRequests} />
            <StatCard title="Punti Assegnati (Mese)" value={stats.pointsThisMonth.toLocaleString()} />
            <StatCard title="Nuovi Clienti (Settimana)" value={stats.newCustomersThisWeek} />

            <ChartContainer title="Nuovi Clienti (Ultimi 7 Giorni)">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.newCustomersData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="clienti" fill="#8884d8" name="Clienti"/>
                    </BarChart>
                </ResponsiveContainer>
            </ChartContainer>

            <ChartContainer title="Storico Punti (Ultimi 6 Mesi)">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData.pointsHistoryData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="punti" stroke="#82ca9d" strokeWidth={2} name="Punti" />
                    </LineChart>
                </ResponsiveContainer>
            </ChartContainer>
        </div>
    );
};

const CompanySettingsForm = ({ initialInfo, onSave }: { initialInfo: CompanyInfo, onSave: (info: CompanyInfo) => Promise<void> }) => {
  const [name, setName] = useState(initialInfo.name);
  const [logo, setLogo] = useState(initialInfo.logo);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  // FIX: Add state for error messages to resolve "Cannot find name 'setError'".
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage('');
    setError('');
    try {
      await onSave({ name, logo });
      setMessage('Impostazioni salvate con successo!');
    // FIX: Capture error object in catch block to fix "Cannot find name 'err'".
    } catch (err: any) {
      setError('Impossibile salvare le impostazioni.');
    } finally {
      setIsSaving(false);
      setTimeout(() => {
        setMessage('');
        setError('');
      }, 3000);
    }
  };

  return (
    <div style={{...styles.card, color: '#111827'}}>
      <h3>Impostazioni Azienda</h3>
      {message && <p style={{ color: 'green' }}>{message}</p>}
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <form onSubmit={handleSubmit} style={styles.form}>
        <div>
          <label htmlFor="companyName" style={styles.label}>Nome Azienda</label>
          <input
            id="companyName"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            style={styles.input}
            required
          />
        </div>
        <div>
          <label htmlFor="companyLogo" style={styles.label}>Logo Azienda</label>
          <input
            id="companyLogo"
            type="file"
            accept="image/png, image/jpeg, image/svg+xml"
            onChange={handleLogoChange}
            ref={fileInputRef}
            style={styles.input}
          />
          {logo && <img src={logo} alt="Anteprima Logo" style={styles.logoPreview} />}
        </div>
        <button type="submit" disabled={isSaving} style={styles.button}>
          {isSaving ? 'Salvataggio...' : 'Salva Impostazioni'}
        </button>
      </form>
    </div>
  );
};

// --- Geofence Settings Form ---
const GeofenceSettingsForm = () => {
  const [geofence, setGeofence] = useState<Geofence>({
      id: 'geo-1',
      name: 'Negozio Principale',
      latitude: 0,
      longitude: 0,
      radius: 100,
      message: 'Benvenuto! Entra per scoprire le offerte di oggi.'
  });
  const [status, setStatus] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
      api.getGeofence().then(g => {
          if (g) setGeofence(g);
      });
  }, []);

  const handleGetCurrentLocation = () => {
      if (!navigator.geolocation) {
          setStatus('Geolocalizzazione non supportata dal browser.');
          return;
      }
      setStatus('Acquisizione posizione in corso...');
      navigator.geolocation.getCurrentPosition(
          (pos) => {
              setGeofence(prev => ({
                  ...prev,
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude
              }));
              setStatus('Posizione acquisita!');
          },
          (err) => {
              setStatus('Errore posizione: ' + err.message);
          }
      );
  };

  const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setIsSaving(true);
      setStatus('');
      try {
          await api.saveGeofence(geofence);
          setStatus('Geofence salvata con successo!');
      } catch (e) {
          setStatus('Errore durante il salvataggio.');
      } finally {
          setIsSaving(false);
      }
  };

  return (
      <div style={{...styles.card, color: '#111827'}}>
          <h3>Impostazioni Geofencing</h3>
          <p style={{marginBottom: '1rem', color: '#666'}}>Configura l'area del negozio per inviare una notifica di benvenuto ai clienti quando si avvicinano.</p>
          <form onSubmit={handleSubmit} style={styles.form}>
               <div>
                  <label style={styles.label}>Nome Area</label>
                  <input type="text" value={geofence.name} onChange={e => setGeofence({...geofence, name: e.target.value})} style={styles.input} required />
               </div>
               <div style={{display: 'flex', gap: '1rem'}}>
                   <div style={{flex: 1}}>
                       <label style={styles.label}>Latitudine</label>
                       <input type="number" step="any" value={geofence.latitude} onChange={e => setGeofence({...geofence, latitude: parseFloat(e.target.value)})} style={styles.input} required />
                   </div>
                   <div style={{flex: 1}}>
                       <label style={styles.label}>Longitudine</label>
                       <input type="number" step="any" value={geofence.longitude} onChange={e => setGeofence({...geofence, longitude: parseFloat(e.target.value)})} style={styles.input} required />
                   </div>
               </div>
               <button type="button" onClick={handleGetCurrentLocation} style={{...styles.button, backgroundColor: '#6b7280', fontSize: '0.9rem'}}>Usa Posizione Corrente</button>
               
               <div>
                   <label style={styles.label}>Raggio (metri)</label>
                   <input type="number" value={geofence.radius} onChange={e => setGeofence({...geofence, radius: parseFloat(e.target.value)})} style={styles.input} required />
               </div>
               
               <div>
                   <label style={styles.label}>Messaggio di Benvenuto</label>
                   <textarea value={geofence.message} onChange={e => setGeofence({...geofence, message: e.target.value})} style={{...styles.input, height: '80px'}} required />
               </div>

               <button type="submit" disabled={isSaving} style={styles.button}>
                   {isSaving ? 'Salvataggio...' : 'Salva Configurazione'}
               </button>
               {status && <p style={{marginTop: '0.5rem', fontWeight: 'bold'}}>{status}</p>}
          </form>
      </div>
  );
};


const MarketingTools = ({ users }: { users: User[] }) => {
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    
    // Email states
    const [scheduledEmails, setScheduledEmails] = useState<ScheduledEmail[]>([]);
    const [emailSubject, setEmailSubject] = useState('');
    const [emailBody, setEmailBody] = useState('');
    const [emailTargetUser, setEmailTargetUser] = useState('all');
    const [sendDate, setSendDate] = useState('');
    const [sendTime, setSendTime] = useState('');
    const [isSchedulingEmail, setIsSchedulingEmail] = useState(false);
    const [emailScheduleStatus, setEmailScheduleStatus] = useState('');


    const fetchMarketingData = useCallback(async () => {
        const feedbackData = await api.getFeedback();
        setFeedback(feedbackData.sort((a,b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()));
        const emailData = await api.getScheduledEmails();
        setScheduledEmails(emailData.sort((a,b) => new Date(b.sendAt).getTime() - new Date(a.sendAt).getTime()));
    }, []);

    useEffect(() => {
        fetchMarketingData();
    }, [fetchMarketingData]);
    
    // Effect for simulating email sending
    useEffect(() => {
        const interval = setInterval(async () => {
            const emails = await api.getScheduledEmails();
            const now = new Date();
            let changed = false;
            for (const email of emails) {
                if (email.status === 'scheduled' && new Date(email.sendAt) <= now) {
                    console.log(`[EMAIL SIM] Sending email "${email.subject}" to ${email.targetUserId}`);
                    await api.updateScheduledEmail({ ...email, status: 'sent' });
                    changed = true;
                }
            }
            if (changed) {
                fetchMarketingData(); // Re-fetch to update UI
            }
        }, 30000); // Check every 30 seconds

        return () => clearInterval(interval);
    }, [fetchMarketingData]);

    const handleScheduleEmail = async (e: React.FormEvent) => {
        e.preventDefault();
        if(!sendDate || !sendTime) {
            setEmailScheduleStatus('Per favore, imposta sia la data che l\'ora.');
            return;
        }
        setIsSchedulingEmail(true);
        setEmailScheduleStatus('Programmazione in corso...');

        // FIX: Replaced 'ora' with the correct state variable 'sendTime' to resolve a reference error.
        const sendAtISO = new Date(`${sendDate}T${sendTime}`).toISOString();

        try {
            await api.saveScheduledEmail({
                subject: emailSubject,
                body: emailBody,
                targetUserId: emailTargetUser,
                sendAt: sendAtISO,
                status: 'scheduled',
                from: 'info@claudiosale.it',
            });
            setEmailScheduleStatus('Email programmata con successo!');
            // Reset form
            setEmailSubject('');
            setEmailBody('');
            setSendDate('');
            setSendTime('');
            fetchMarketingData();
        } catch (error) {
            setEmailScheduleStatus('Errore durante la programmazione.');
        } finally {
            setIsSchedulingEmail(false);
        }
    };

    const getUserName = (userId?: string) => {
        if (!userId) return 'Anonimo';
        if (userId === 'all') return 'Tutti gli Utenti';
        const user = users.find(u => u.id === userId);
        return user ? `${user.firstName} ${user.lastName}` : 'Utente Sconosciuto';
    };

    const getStatusColor = (status: 'scheduled' | 'sent' | 'failed') => {
        if (status === 'sent') return '#28a745';
        if (status === 'failed') return '#dc3545';
        return '#17a2b8';
    };

    return (
        <>
            <div style={{...styles.card, color: '#111827', marginBottom: '2rem'}}>
                <h3>Programma Email Marketing (Da: info@claudiosale.it)</h3>
                <form onSubmit={handleScheduleEmail} style={styles.form}>
                    <input type="text" placeholder="Oggetto Email" value={emailSubject} onChange={e => setEmailSubject(e.target.value)} required style={styles.input} />
                    <textarea placeholder="Corpo Email" value={emailBody} onChange={e => setEmailBody(e.target.value)} required style={{...styles.input, height: '120px'}} />
                    <select value={emailTargetUser} onChange={e => setEmailTargetUser(e.target.value)} style={styles.input}>
                        <option value="all">Tutti gli Utenti</option>
                        {users.map(u => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}
                    </select>
                    <div style={{display: 'flex', gap: '1rem'}}>
                        <input type="date" value={sendDate} onChange={e => setSendDate(e.target.value)} required style={{...styles.input, flex: 1}} />
                        <input type="time" value={sendTime} onChange={e => setSendTime(e.target.value)} required style={{...styles.input, flex: 1}} />
                    </div>
                    <button type="submit" disabled={isSchedulingEmail} style={styles.button}>{isSchedulingEmail ? 'Programmazione...' : 'Programma Email'}</button>
                    {emailScheduleStatus && <p>{emailScheduleStatus}</p>}
                </form>
                <div style={{marginTop: '2rem'}}>
                    <h4>Email Programmate e Inviate</h4>
                    {scheduledEmails.length > 0 ? (
                        <div style={{overflowX: 'auto'}}>
                            <table style={styles.table}>
                                <thead><tr><th style={styles.th}>Oggetto</th><th style={styles.th}>Destinatario</th><th style={styles.th}>Data Invio</th><th style={styles.th}>Stato</th></tr></thead>
                                <tbody>
                                    {scheduledEmails.map(email => (
                                        <tr key={email.id}>
                                            <td style={styles.td}>{email.subject}</td>
                                            <td style={styles.td}>{getUserName(email.targetUserId)}</td>
                                            <td style={styles.td}>{new Date(email.sendAt).toLocaleString('it-IT')}</td>
                                            <td style={styles.td}>
                                                 <span style={{ ...styles.statusBadge, backgroundColor: getStatusColor(email.status) }}>
                                                    {email.status}
                                                  </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <p>Nessuna email programmata.</p>}
                </div>
            </div>

            <div style={{...styles.card, color: '#111827', marginBottom: '2rem'}}>
                <h3>Feedback Utenti ({feedback.length})</h3>
                {feedback.length > 0 ? (
                    feedback.map(fb => (
                        <div key={fb.id} style={styles.listItem}>
                            <p><b>Da:</b> {getUserName(fb.userId)}</p>
                            <p><b>Tipo:</b> <span style={styles.feedbackTypeBadge}>{fb.type}</span></p>
                            <p><b>Data:</b> {new Date(fb.submittedAt).toLocaleString()}</p>
                            <p style={{marginTop: '0.5rem', whiteSpace: 'pre-wrap'}}>{fb.message}</p>
                        </div>
                    ))
                ) : <p>Nessun feedback è stato ancora inviato.</p>}
            </div>
            
             <div style={{...styles.card, color: '#111827'}}>
                <h3>Riepilogo Clienti per Riferimento</h3>
                <div style={{overflowX: 'auto'}}>
                     <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Nome</th>
                          <th style={styles.th}>Email</th>
                          <th style={styles.th}>Punti</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map(user => (
                          <tr key={user.id}>
                            <td style={styles.td}>{user.firstName} {user.lastName}</td>
                            <td style={styles.td}>{user.email}</td>
                            <td style={styles.td}>{user.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                </div>
            </div>
        </>
    );
};

const QrScannerView = ({ onClose }: { onClose: () => void }) => {
    const [scannedUser, setScannedUser] = useState<User | null>(null);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const scannerRef = useRef<any>(null);

    const onScanSuccess = async (decodedText: string) => {
        if(scannerRef.current && scannerRef.current.isScanning) {
            try {
                await scannerRef.current.stop();
            } catch (e) {
                console.error("Errore durante lo stop dello scanner", e);
            }
        }
        setIsLoading(true);
        setError('');
        try {
            const user = await api.getUserById(decodedText);
            if (user) {
                setScannedUser(user);
            } else {
                setError(`Utente non trovato per ID: ${decodedText}`);
            }
        } catch (e: any) {
            setError(e.message || "Impossibile recuperare i dati dell'utente.");
        } finally {
            setIsLoading(false);
        }
    };

    const startScanner = useCallback(() => {
        if (!scannerRef.current) return;
        setScannedUser(null);
        setError('');
        setIsLoading(true);
        scannerRef.current.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 250, height: 250 } },
            onScanSuccess,
            (errorMessage: string) => {} // Ignore non-successful scans
        ).then(() => {
            setIsLoading(false);
        }).catch((err: any) => {
            setError(`Impossibile avviare lo scanner: ${err.message}. Per favore, concedi i permessi per la fotocamera.`);
            setIsLoading(false);
        });
    }, []);

    useEffect(() => {
        if (typeof Html5Qrcode === 'undefined') {
            setError("La libreria per la scansione QR non è stata caricata. Per favore, controlla la tua connessione e ricarica la pagina.");
            setIsLoading(false);
            return;
        }

        scannerRef.current = new Html5Qrcode("qr-reader");
        startScanner();

        return () => {
             if (scannerRef.current && scannerRef.current.isScanning) {
                scannerRef.current.stop().catch((err: any) => console.error("Impossibile fermare lo scanner allo smontaggio", err));
            }
        };
    }, [startScanner]);

    return (
        <div style={{...styles.card, color: '#111827', textAlign: 'center'}}>
            <h3>Scansiona QR Code Utente</h3>
            {!scannedUser && (
                <div id="qr-reader" style={{ width: '100%', maxWidth: '500px', margin: '1rem auto', border: '1px solid #ddd', borderRadius: '8px', overflow: 'hidden' }}></div>
            )}
            {isLoading && !scannedUser && <p>Richiesta accesso fotocamera...</p>}
            {error && <p style={{ color: 'red', marginTop: '1rem' }}>{error}</p>}
            
            {scannedUser ? (
                <div style={styles.scannedUserCard}>
                    <h4 style={{color: '#155724', margin: '0 0 1rem 0'}}>Utente Verificato</h4>
                    <p><strong>Nome:</strong> {scannedUser.firstName} {scannedUser.lastName}</p>
                    <p><strong>Email:</strong> {scannedUser.email}</p>
                    <p><strong>Telefono:</strong> {scannedUser.phone}</p>
                    <p><strong>Punti:</strong> <span style={{fontSize: '1.5rem', fontWeight: 'bold'}}>{scannedUser.points}</span></p>
                    <div style={{marginTop: '1.5rem'}}>
                        <button onClick={startScanner} style={{...styles.button, marginRight: '1rem'}}>Scansiona un Altro</button>
                        <button onClick={onClose} style={{...styles.button, backgroundColor: '#6b7280'}}>Chiudi</button>
                    </div>
                </div>
            ) : (
                 <button onClick={onClose} style={{...styles.button, backgroundColor: '#6b7280', marginTop: '1rem'}}>Annulla Scansione</button>
            )}
        </div>
    );
};

const ImageModal = ({ src, onClose }: { src: string; onClose: () => void }) => {
    useEffect(() => {
        const handleEsc = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [onClose]);

    return (
        <div style={styles.modalOverlay} onClick={onClose}>
            <div style={{ ...styles.modalContent, padding: '1rem', width: 'auto', maxWidth: '90vw', maxHeight: '90vh' }} onClick={e => e.stopPropagation()}>
                <img src={src} alt="Scontrino ingrandito" style={{ maxWidth: '100%', maxHeight: 'calc(90vh - 80px)', display: 'block', objectFit: 'contain' }} />
                <button onClick={onClose} style={{...styles.button, marginTop: '1rem', width: '100%'}}>Chiudi</button>
            </div>
        </div>
    );
};


const CustomerDetailView = ({ user, recharges, onBack, onAddPoints }: { user: User, recharges: RechargeRequest[], onBack: () => void, onAddPoints: (userId: string) => void }) => {
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  
  return (
    <>
      <div style={styles.customerViewContainer}>
        <button onClick={onBack} style={{...styles.button, marginBottom: '1.5rem', backgroundColor: '#6b7280'}}>
          &larr; Torna alla Lista Clienti
        </button>

        {/* User Info Section */}
        <div style={styles.customerDetailHeader}>
          <div>
            <h3>{user.firstName} {user.lastName}</h3>
            <p style={styles.customerDetailSubtext}>{user.email} &bull; {user.phone}</p>
            <p style={styles.customerDetailSubtext}>Cliente dal: {new Date(user.registeredAt).toLocaleDateString('it-IT')}</p>
          </div>
          <div style={styles.customerPoints}>
            <span style={styles.customerPointsValue}>{user.points}</span> Punti
          </div>
        </div>
        
        {/* Actions */}
        <div style={{ margin: '1.5rem 0', borderTop: '1px solid #eee', paddingTop: '1.5rem' }}>
            <button onClick={() => onAddPoints(user.id)} style={styles.button}>
                Aggiungi Punti Manualmente
            </button>
        </div>

        {/* Recharges Section */}
        <h4>Storico Scontrini Caricati ({recharges.length})</h4>
        {recharges.length === 0 ? (
          <p>Questo utente non ha ancora caricato scontrini.</p>
        ) : (
          <div style={styles.rechargeGrid}>
            {recharges.map(recharge => (
              <div key={recharge.id} style={styles.rechargeCard}>
                <img 
                  src={recharge.receiptImage} 
                  alt="Scontrino" 
                  style={{...styles.rechargeImage, cursor: 'pointer'}}
                  onClick={() => setViewingImage(recharge.receiptImage)}
                  title="Clicca per ingrandire"
                />
                <div style={styles.rechargeInfo}>
                  <p><strong>Punti:</strong> {recharge.pointsAwarded || 'N/A'}</p>
                  <p><strong>Data Scontrino:</strong> {recharge.receiptDate || 'N/A'}</p>
                  <p><strong>Inviato il:</strong> {new Date(recharge.submittedAt).toLocaleDateString('it-IT')}</p>
                  <span style={{
                      ...styles.statusBadge,
                      backgroundColor: recharge.status === 'approved' ? '#28a745' : recharge.status === 'rejected' ? '#dc3545' : '#ffc107',
                      color: recharge.status === 'pending' ? '#111827' : '#fff'
                  }}>
                      {recharge.status === 'approved' ? 'Approvato' : recharge.status === 'rejected' ? 'Rifiutato' : 'In attesa'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {viewingImage && <ImageModal src={viewingImage} onClose={() => setViewingImage(null)} />}
    </>
  );
};


type SortableKeys = 'name' | 'email' | 'points' | 'rechargeCount';

const AdminDashboard = ({ user, onLogout, companyInfo, onCompanyInfoUpdate }: { user: User, onLogout: () => void, companyInfo: CompanyInfo, onCompanyInfoUpdate: (info: CompanyInfo) => Promise<void> }) => {
  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [view, setView] = useState<'dashboard' | 'recharges' | 'customers' | 'settings' | 'marketing' | 'qrscanner' | 'geofencing'>('dashboard');
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: SortableKeys | null; direction: 'ascending' | 'descending' }>({ key: null, direction: 'ascending' });
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  
  const fetchRecharges = useCallback(async () => {
      const data = await api.getRecharges();
      setRecharges(data.sort((a,b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()));
  }, []);

  const fetchUsers = useCallback(async () => {
      const data = await api.getUsers();
      // Exclude admin from the general user list
      setUsers(data.filter(u => u.id !== 'admin-001'));
  }, []);

  useEffect(() => {
    fetchRecharges();
    fetchUsers();
  }, [fetchRecharges, fetchUsers]);

  useEffect(() => {
    // Reset selected user when changing main view
    setSelectedUser(null);
  }, [view]);
  
  const handleRechargeUpdate = async (rechargeId: string, newStatus: 'approved' | 'rejected') => {
      let allRecharges = await api.getRecharges();
      const rechargeIndex = allRecharges.findIndex(r => r.id === rechargeId);
      if(rechargeIndex === -1) return;
      
      const recharge = allRecharges[rechargeIndex];
      recharge.status = newStatus;
      recharge.processedAt = new Date().toISOString(); // Set processing date
      
      if (newStatus === 'approved' && recharge.pointsAwarded) {
          const allUsers = await api.getUsers(); // Need to fetch all to find the user
          let targetUser = allUsers.find(u => u.id === recharge!.userId);
          if (targetUser) {
              targetUser.points += recharge.pointsAwarded;
              await api.updateUser(targetUser);
          }
      }

      // This is a simulation since the mock API doesn't have an update function
      localStorage.setItem('fidelity-recharges', JSON.stringify(allRecharges));
      fetchRecharges(); // Refresh recharges list
      fetchUsers(); // Refresh users list to reflect new points
  };

  const handleAddPoints = async (userId: string) => {
    const amountStr = prompt("Inserisci l'importo in Euro da convertire in punti (es. 10.50).\n1€ = 1 punto (verrà arrotondato per difetto).");
    if (amountStr === null) return; // User canceled the prompt

    const normalizedAmountStr = amountStr.replace(',', '.');
    const amountInEuro = parseFloat(normalizedAmountStr);

    if (isNaN(amountInEuro) || amountInEuro <= 0) {
        alert("Per favore, inserisci un importo numerico positivo valido.");
        return;
    }

    const pointsToAdd = Math.floor(amountInEuro);

    if (pointsToAdd === 0) {
        alert("L'importo inserito è inferiore a 1€ e non corrisponde a nessun punto.");
        return;
    }

    try {
        const userToUpdate = users.find(u => u.id === userId); // Find user from component state
        if (userToUpdate) {
            const updatedUserObject = { ...userToUpdate, points: userToUpdate.points + pointsToAdd };
            
            // Persist change and get the saved user object back
            const savedUser = await api.updateUser(updatedUserObject);

            // Update the main user list in state
            setUsers(prevUsers => prevUsers.map(u => u.id === userId ? savedUser : u));
            
            // If viewing this user's details, update that state as well
            if (selectedUser && selectedUser.id === userId) {
                setSelectedUser(savedUser);
            }

            alert(`Conversione riuscita! ${pointsToAdd} punti (da ${amountInEuro.toFixed(2)}€) sono stati aggiunti con successo a ${savedUser.firstName} ${savedUser.lastName}.`);
        } else {
             alert("Utente non trovato.");
        }
    } catch (error) {
        console.error("Impossibile aggiungere punti:", error);
        alert("Si è verificato un errore durante l'aggiunta dei punti.");
    }
  };


  const handleExportData = () => {
    const headers = "Nome,Cognome,Email,Telefono,Punti,DataRegistrazione\n";
    const csvContent = users.map(u => 
        [
            `"${u.firstName.replace(/"/g, '""')}"`,
            `"${u.lastName.replace(/"/g, '""')}"`,
            `"${u.email}"`,
            `"${u.phone}"`,
            u.points,
            `"${new Date(u.registeredAt).toISOString()}"`
        ].join(',')
    ).join('\n');

    // Add Byte Order Mark (BOM) for Excel compatibility and current date to filename
    const blob = new Blob(["\uFEFF" + headers + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        const dateStr = new Date().toISOString().split('T')[0];
        link.setAttribute("download", `clienti_fidelity_${dateStr}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }
  };

  const requestSort = (key: SortableKeys) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const sortedAndFilteredUsers = useMemo(() => {
    const usersWithRechargeCount = users.map(user => ({
        ...user,
        rechargeCount: recharges.filter(r => r.userId === user.id).length,
    }));

    let filteredUsers = usersWithRechargeCount;
    if (searchQuery) {
        const lowercasedQuery = searchQuery.toLowerCase();
        filteredUsers = usersWithRechargeCount.filter(user =>
            `${user.firstName} ${user.lastName}`.toLowerCase().includes(lowercasedQuery) ||
            user.email.toLowerCase().includes(lowercasedQuery)
        );
    }
    
    let sortableUsers = [...filteredUsers];
    if (sortConfig.key !== null) {
        sortableUsers.sort((a, b) => {
            let aValue: string | number;
            let bValue: string | number;

            if (sortConfig.key === 'name') {
                aValue = `${a.firstName} ${a.lastName}`;
                bValue = `${b.firstName} ${b.lastName}`;
            } else {
                aValue = a[sortConfig.key];
                bValue = b[sortConfig.key];
            }

            let comparison = 0;
            if (typeof aValue === 'string' && typeof bValue === 'string') {
                comparison = aValue.localeCompare(bValue, 'it');
            } else if (typeof aValue === 'number' && typeof bValue === 'number') {
                comparison = aValue - bValue;
            }
            
            return sortConfig.direction === 'ascending' ? comparison : -comparison;
        });
    }

    return sortableUsers;
  }, [users, recharges, searchQuery, sortConfig]);
  
  const pendingRecharges = recharges.filter(r => r.status === 'pending');

  return (
    <div style={styles.container}>
      <header style={styles.dashboardHeader}>
        <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
           {companyInfo.logo && <img src={companyInfo.logo} alt="Logo Azienda" style={styles.headerLogo} />}
           <h2 style={{color: '#E5E7EB', margin: 0}}>Pannello Admin</h2>
        </div>
        <button onClick={onLogout} style={styles.button}>Esci</button>
      </header>
      <nav style={styles.nav}>
          <button onClick={() => setView('dashboard')} style={view === 'dashboard' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Dashboard</button>
          <button onClick={() => setView('recharges')} style={view === 'recharges' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Richieste Ricarica</button>
          <button onClick={() => setView('customers')} style={view === 'customers' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Clienti</button>
          <button onClick={() => setView('marketing')} style={view === 'marketing' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Marketing</button>
          <button onClick={() => setView('qrscanner')} style={view === 'qrscanner' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Scansiona QR</button>
          <button onClick={() => setView('geofencing')} style={view === 'geofencing' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Geofencing</button>
          <button onClick={() => setView('settings')} style={view === 'settings' ? {...styles.navButton, ...styles.navButtonActive} : styles.navButton}>Impostazioni</button>
      </nav>
      <main>
        {view === 'dashboard' && <DashboardView users={users} recharges={recharges} />}

        {view === 'recharges' && (
            <div style={{...styles.card, color: '#111827'}}>
                <h3>Richieste di Ricarica in Attesa ({pendingRecharges.length})</h3>
                {pendingRecharges.length === 0 ? <p>Nessuna richiesta in attesa.</p> : pendingRecharges.map(recharge => {
                    const user = users.find(u => u.id === recharge.userId);
                    return (
                        <div key={recharge.id} style={styles.listItem}>
                            <p><b>Utente:</b> {user ? `${user.firstName} ${user.lastName}` : 'Sconosciuto'}</p>
                            <p><b>Punti da Assegnare:</b> {recharge.pointsAwarded}</p>
                            <p><b>Data Scontrino:</b> {recharge.receiptDate || 'N/D'}</p>
                            <p><b>Ora Scontrino:</b> {recharge.receiptTime || 'N/D'}</p>
                            <p><b>N° Scontrino:</b> {recharge.receiptNumber || 'N/D'}</p>
                            <p><b>Inviato il:</b> {new Date(recharge.submittedAt).toLocaleString()}</p>
                            <img
                                src={recharge.receiptImage}
                                alt="Scontrino"
                                style={{maxWidth: '150px', marginTop: '10px', cursor: 'pointer', borderRadius: '4px', border: '1px solid #ccc'}}
                                onClick={() => setViewingImage(recharge.receiptImage)}
                                title="Clicca per ingrandire"
                            />
                            <div style={{marginTop: '10px'}}>
                                <button onClick={() => handleRechargeUpdate(recharge.id, 'approved')} style={{...styles.button, backgroundColor: '#28a745', marginRight: '10px'}}>Approva</button>
                                <button onClick={() => handleRechargeUpdate(recharge.id, 'rejected')} style={{...styles.button, backgroundColor: '#dc3545'}}>Rifiuta</button>
                            </div>
                        </div>
                    );
                })}
            </div>
        )}
        {view === 'customers' && (
            selectedUser ? (
                 <CustomerDetailView
                    user={selectedUser}
                    recharges={recharges.filter(r => r.userId === selectedUser.id).sort((a,b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())}
                    onBack={() => setSelectedUser(null)}
                    onAddPoints={handleAddPoints}
                />
            ) : (
            <div style={styles.customerViewContainer}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem'}}>
                    <h3>Clienti Registrati ({sortedAndFilteredUsers.length})</h3>
                    <div style={{display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap'}}>
                         <input
                            type="text"
                            placeholder="Cerca per nome o email..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{...styles.input, width: '250px'}}
                        />
                         <button onClick={handleExportData} style={{...styles.button, backgroundColor: '#1d4ed8' }}>
                            Esporta Dati
                        </button>
                        <button onClick={() => setIsAddCustomerModalOpen(true)} style={styles.button}>
                            Aggiungi Cliente
                        </button>
                    </div>
                </div>
                <div style={{overflowX: 'auto'}}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>
                            <button onClick={() => requestSort('name')} style={styles.sortButton}>
                              Nome {sortConfig.key === 'name' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}
                            </button>
                          </th>
                          <th style={styles.th}>
                             <button onClick={() => requestSort('email')} style={styles.sortButton}>
                              Email {sortConfig.key === 'email' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}
                            </button>
                          </th>
                          <th style={styles.th}>Telefono</th>
                          <th style={styles.th}>
                             <button onClick={() => requestSort('points')} style={styles.sortButton}>
                              Punti {sortConfig.key === 'points' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}
                            </button>
                          </th>
                          <th style={styles.th}>
                             <button onClick={() => requestSort('rechargeCount')} style={styles.sortButton}>
                              Scontrini {sortConfig.key === 'rechargeCount' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedAndFilteredUsers.map(user => (
                          <tr key={user.id} onClick={() => setSelectedUser(user)} title="Visualizza dettagli cliente">
                            <td style={styles.td}>{user.firstName} {user.lastName}</td>
                            <td style={styles.td}>{user.email}</td>
                            <td style={styles.td}>{user.phone}</td>
                            <td style={styles.td}>{user.points}</td>
                            <td style={styles.td}>{user.rechargeCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                </div>
            </div>
            )
        )}
        {view === 'marketing' && <MarketingTools users={users} />}
        {view === 'qrscanner' && <QrScannerView onClose={() => setView('dashboard')} />}
        {view === 'geofencing' && <GeofenceSettingsForm />}
        {view === 'settings' && (
          <CompanySettingsForm initialInfo={companyInfo} onSave={onCompanyInfoUpdate} />
        )}
      </main>
      {viewingImage && <ImageModal src={viewingImage} onClose={() => setViewingImage(null)} />}
      {isAddCustomerModalOpen && <AddCustomerModal onClose={() => setIsAddCustomerModalOpen(false)} onCustomerAdded={fetchUsers} />}
    </div>
  );
};

// --- Styles ---
const styles: { [key: string]: React.CSSProperties } = {
  container: { maxWidth: '1200px', margin: '0 auto', padding: '20px', fontFamily: 'Arial, sans-serif' },
  header: { textAlign: 'center', marginBottom: '2rem', color: '#111827' },
  dashboardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '1rem', borderBottom: '1px solid #374151', marginBottom: '1rem' },
  form: { display: 'flex', flexDirection: 'column', gap: '1rem' },
  input: { padding: '12px', fontSize: '1rem', border: '1px solid #ccc', borderRadius: '4px', width: '100%', boxSizing: 'border-box', backgroundColor: '#fff', color: '#111827' },
  button: { padding: '12px 20px', fontSize: '1rem', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', transition: 'background-color 0.2s' },
  linkButton: { background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', padding: '10px', textDecoration: 'underline', width: '100%', textAlign: 'center', marginTop: '1rem' },
  nav: { display: 'flex', gap: '1rem', marginBottom: '1rem', borderBottom: '1px solid #374151', paddingBottom: '1rem', flexWrap: 'wrap' },
  navButton: { padding: '10px 15px', fontSize: '1rem', backgroundColor: '#374151', color: '#D1D5DB', border: '1px solid #4B5563', borderRadius: '4px', cursor: 'pointer' },
  navButtonActive: { backgroundColor: '#4f46e5', color: 'white', borderColor: '#4f46e5' },
  userNavButton: { padding: '10px 15px', fontSize: '1rem', backgroundColor: 'transparent', color: '#D1D5DB', border: '1px solid #4B5563', borderRadius: '4px', cursor: 'pointer' },
  userNavButtonActive: { backgroundColor: '#4f46e5', color: 'white', borderColor: '#4f46e5' },
  card: { padding: '1.5rem', border: '1px solid #ddd', borderRadius: '8px', marginBottom: '1rem', backgroundColor: '#fff', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' },
  customerViewContainer: { padding: '1.5rem', border: '1px solid #dee2e6', borderRadius: '8px', marginBottom: '1rem', backgroundColor: '#f8f9fa', color: '#111827', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' },
  listItem: { padding: '1rem 0', borderBottom: '1px solid #eee' },
  table: { width: '100%', borderCollapse: 'collapse', marginTop: '1rem' },
  th: { borderBottom: '2px solid #ced4da', padding: '16px', textAlign: 'left', backgroundColor: '#e9ecef', fontWeight: 600, color: '#495057', textTransform: 'uppercase', fontSize: '0.8rem' },
  td: { borderBottom: '1px solid #dee2e6', padding: '16px', textAlign: 'left', color: '#1e3a8a' },
  label: { display: 'block', marginBottom: '0.5rem', fontWeight: 'bold', textAlign: 'left' },
  logoPreview: { maxWidth: '150px', maxHeight: '150px', marginTop: '1rem', border: '1px solid #ccc', borderRadius: '4px' },
  smallButton: {
    padding: '5px 10px',
    fontSize: '0.8rem',
    backgroundColor: '#6c757d',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
   sortButton: {
    background: 'none',
    border: 'none',
    color: 'inherit',
    cursor: 'pointer',
    padding: 0,
    font: 'inherit',
    fontWeight: 'bold',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
  },
  // Dashboard and Stat Card Styles
  dashboardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
    gap: '1.5rem',
  },
  statCard: {
    backgroundColor: '#f9fafb',
    padding: '1.5rem',
    borderRadius: '8px',
    textAlign: 'center',
    border: '1px solid #e5e7eb',
    color: '#111827',
  },
  statCardTitle: {
    margin: '0 0 0.5rem 0',
    fontSize: '0.9rem',
    fontWeight: 600,
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  statCardValue: {
    margin: 0,
    fontSize: '2.25rem',
    fontWeight: 'bold',
    color: '#111827',
    lineHeight: 1.1,
  },
  // Digital Card Styles
  digitalCardWrapper: {
    perspective: '1000px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '2rem 0',
  },
  digitalCard: {
    width: '350px',
    height: '220px',
    borderRadius: '15px',
    padding: '20px',
    color: '#E5E7EB',
    position: 'relative',
    overflow: 'hidden',
    transformStyle: 'preserve-d',
    transition: 'transform 0.1s linear',
    transform: 'rotateY(var(--rotate-x, 0)) rotateX(var(--rotate-y, 0))',
    background: `
      radial-gradient(600px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(255, 255, 255, 0.1), transparent 40%),
      repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.03) 0px, rgba(255, 255, 255, 0.03) 1px, transparent 1px, transparent 10px),
      repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.03) 0px, rgba(255, 255, 255, 0.03) 1px, transparent 1px, transparent 10px),
      linear-gradient(135deg, #111827 0%, #000000 100%)
    `,
    backgroundSize: '100% 100%, 100% 100%, 100% 100%, 100% 100%',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
  },
  digitalCardContent: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLogo: {
    fontWeight: 'bold',
    fontSize: '1.1rem',
    fontFamily: 'monospace',
  },
  cardLogoImage: {
    maxHeight: '40px',
    maxWidth: '120px',
    objectFit: 'contain',
  },
  cardChip: {
    width: '40px',
    height: '30px',
    background: 'linear-gradient(135deg, #d4af37, #b28a2a)',
    borderRadius: '4px',
    border: '1px solid rgba(255,255,255,0.2)',
  },
  cardBody: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
  },
  qrCode: {
    width: '80px',
    height: '80px',
    borderRadius: '8px',
    backgroundColor: '#fff',
    padding: '5px',
    boxSizing: 'content-box'
  },
  pointsBalance: {
    textAlign: 'right',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
  },
  pointsValue: {
    fontSize: '2.5rem',
    fontWeight: 'bold',
    lineHeight: 1,
  },
  pointsLabel: {
    fontSize: '0.8rem',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    color: '#9CA3AF',
  },
  creditBalance: {
    borderTop: '1px solid rgba(255,255,255,0.2)',
    paddingTop: '0.5rem',
  },
  creditValue: {
    fontSize: '1.5rem',
    fontWeight: 'bold',
    lineHeight: 1,
  },
  creditLabel: {
    fontSize: '0.75rem',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    color: '#9CA3AF',
  },
  cardFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  cardNumber: {
    fontFamily: 'monospace',
    fontSize: '1.1rem',
    letterSpacing: '2px',
  },
  cardHolder: {
    fontSize: '1rem',
    textTransform: 'uppercase',
  },
  // Modal Styles
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    backdropFilter: 'blur(5px)',
  },
  modalContent: {
    backgroundColor: '#fff',
    color: '#111827',
    padding: '2rem',
    borderRadius: '12px',
    textAlign: 'center',
    maxWidth: '90%',
    width: '450px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
    animation: 'modalFadeIn 0.3s ease-out forwards'
  },
  modalHeader: {
      marginBottom: '1.5rem',
      fontSize: '1.5rem',
      fontWeight: 600,
  },
  modalQrCode: {
      width: '250px',
      height: '250px',
      margin: '0 auto',
      display: 'block',
      borderRadius: '8px',
  },
  modalText: {
      marginTop: '1.5rem',
      fontSize: '1.2rem',
      fontWeight: 'bold',
  },
  modalSubText: {
      marginTop: '0.5rem',
      fontSize: '0.9rem',
      color: '#6B7280',
      fontFamily: 'monospace',
  },
  feedbackTypeBadge: {
    display: 'inline-block',
    padding: '0.2em 0.6em',
    fontSize: '0.75rem',
    fontWeight: 'bold',
    lineHeight: 1,
    color: '#fff',
    textAlign: 'center',
    whiteSpace: 'nowrap',
    verticalAlign: 'baseline',
    borderRadius: '0.25rem',
    backgroundColor: '#6b7280',
    textTransform: 'capitalize'
  },
  scannedUserCard: {
    marginTop: '1.5rem',
    padding: '1.5rem',
    border: '1px solid #c3e6cb',
    borderRadius: '8px',
    backgroundColor: '#d4edda',
    color: '#155724',
    textAlign: 'left',
  },
  // Point History Styles
  historyList: {
      listStyle: 'none',
      padding: 0,
      margin: 0,
  },
  historyListItem: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '1rem',
      borderBottom: '1px solid #e5e7eb',
  },
  historyItemDetails: {
      display: 'flex',
      flexDirection: 'column',
  },
  historyItemDescription: {
      fontWeight: 600,
      color: '#111827',
  },
  historyItemDate: {
      fontSize: '0.875rem',
      color: '#6b7280',
      marginTop: '0.25rem',
  },
  historyItemPoints: {
      fontSize: '1.25rem',
      fontWeight: 'bold',
      color: '#16a34a',
  },
  // Customer Detail View
  customerDetailHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' },
  customerDetailSubtext: { fontSize: '0.9rem', color: '#6b7280', margin: '0.25rem 0' },
  customerPoints: { textAlign: 'right', color: '#4f46e5' },
  customerPointsValue: { display: 'block', fontSize: '2.5rem', fontWeight: 'bold', lineHeight: 1 },
  rechargeGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1rem', marginTop: '1rem' },
  rechargeCard: { border: '1px solid #ddd', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#f9fafb' },
  rechargeImage: { width: '100%', height: '150px', objectFit: 'cover', display: 'block' },
  rechargeInfo: { padding: '1rem' },
  statusBadge: {
    display: 'inline-block',
    padding: '0.25em 0.6em',
    fontSize: '0.75rem',
    fontWeight: 'bold',
    lineHeight: 1,
    textAlign: 'center',
    whiteSpace: 'nowrap',
    verticalAlign: 'baseline',
    borderRadius: '0.25rem',
    marginTop: '0.5rem',
    textTransform: 'capitalize',
    color: '#fff',
  },
  headerLogo: {
    maxHeight: '40px',
    objectFit: 'contain',
  },
  authLogo: {
    display: 'block',
    margin: '0 auto 2rem auto',
    maxHeight: '60px',
    objectFit: 'contain',
  },
  notificationToast: {
    position: 'fixed',
    bottom: '2rem',
    left: '50%',
    transform: 'translateX(-50%)',
    backgroundColor: '#374151',
    color: '#fff',
    padding: '1rem 1.5rem',
    borderRadius: '8px',
    boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2000,
    minWidth: '300px',
    maxWidth: '90%',
    border: '1px solid #4B5563',
    animation: 'modalFadeIn 0.3s ease-out forwards'
  },
  notificationClose: {
    background: 'none',
    border: 'none',
    color: '#9CA3AF',
    cursor: 'pointer',
    fontSize: '1.2rem',
    padding: '0 0.5rem',
  },
};

// Add keyframes for modal animation
const styleSheet = document.createElement("style")
styleSheet.type = "text/css"
styleSheet.innerText = `
@keyframes modalFadeIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

/* Make Recharts tooltips look good on this background */
.recharts-default-tooltip {
    background-color: #fff !important;
    border-color: #ccc !important;
    color: #111827 !important;
}

/* Style the video element from the QR Scanner library */
#qr-reader video {
    width: 100% !important;
    height: auto !important;
    border-radius: 8px;
}

/* Zebra striping and hover effect for customer table */
table tbody tr:nth-of-type(odd) {
    background-color: #f9f9f9;
}
table tbody tr[title="Visualizza dettagli cliente"]:hover {
    background-color: #e9ecef;
    cursor: pointer;
}
`;
document.head.appendChild(styleSheet);


export default App;
