import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar, type AppPage } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { SupportModal, type SupportTopic } from './components/SupportModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { TicketModal, type TicketData } from './components/TicketModal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { SeatSelectionPage } from './pages/SeatSelectionPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { MyBookingsPage } from './pages/MyBookingsPage.tsx';
import { TrackingPage } from './pages/TrackingPage.tsx';
import { UserDashboardPage } from './pages/UserDashboardPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { TravelHelper } from './components/TravelHelper.tsx';

function BusGoShell() {
  const { t, user, openAuthModal } = useApp();
  const [page, setPage] = useState<AppPage>('home');
  const [sectionTick, setSectionTick] = useState(0);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [activeReservationId, setActiveReservationId] = useState<string>('');
  const [trackingQuery, setTrackingQuery] = useState<string>('');
  const [activeTicket, setActiveTicket] = useState<TicketData | null>(null);
  const [supportTopic, setSupportTopic] = useState<SupportTopic | null>(null);

  // Restore active checkout reservation across page refreshes via URL query string
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rsv = params.get('rsv');
    const sch = params.get('sch');
    if (rsv) {
      setActiveReservationId(rsv);
      if (sch) setSelectedScheduleId(sch);
      setPage('checkout');
    } else if (sch) {
      setSelectedScheduleId(sch);
      setPage('seats');
    }
  }, []);

  const updateUrl = (params: Record<string, string | null>) => {
    const url = new URL(window.location.href);
    Object.entries(params).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    });
    window.history.replaceState({}, '', url.toString());
  };

  const handleNavigate = (target: AppPage) => {
    if (target !== 'checkout') updateUrl({ rsv: null });
    if (target !== 'seats' && target !== 'checkout') updateUrl({ sch: null });
    setPage(target);
    if (target === 'search' || target === 'picks' || target === 'offers' || target === 'support') {
      setSectionTick((n) => n + 1);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleJumpSection = (sectionId: string) => {
    const isHomeMounted =
      page === 'home' || page === 'search' || page === 'picks' || page === 'offers' || page === 'support';
    if (!isHomeMounted) {
      setPage('home');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectSchedule = (scheduleId: string) => {
    setSelectedScheduleId(scheduleId);
    updateUrl({ sch: scheduleId, rsv: null });
    setPage('seats');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReserved = (reservationGroupId: string, scheduleId: string) => {
    setActiveReservationId(reservationGroupId);
    setSelectedScheduleId(scheduleId);
    updateUrl({ rsv: reservationGroupId, sch: scheduleId });
    setPage('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isHomeFamily =
    page === 'home' || page === 'search' || page === 'picks' || page === 'offers' || page === 'support';

  return (
    <div className="relative min-h-screen flex flex-col aurora-canvas text-[#1E1730] dark:text-[#FFFFFF] transition-colors">
      <div className="relative z-10 flex flex-col flex-1">
      <Navbar currentPage={page} onNavigate={handleNavigate} />

      <main className="flex-1">
        {isHomeFamily && (
          <HomePage
            initialView={page}
            sectionTick={sectionTick}
            onSelectSchedule={handleSelectSchedule}
            onNavigateOffers={() => handleNavigate('offers')}
            onNavigatePicks={() => handleNavigate('picks')}
            onOpenSupport={(topic) => setSupportTopic(topic)}
          />
        )}

        {page === 'seats' && selectedScheduleId && (
          <SeatSelectionPage
            scheduleId={selectedScheduleId}
            onBack={() => handleNavigate('home')}
            onReserved={handleReserved}
          />
        )}

        {page === 'checkout' && activeReservationId && (
          <CheckoutPage
            reservationGroupId={activeReservationId}
            onExpired={(sid) => {
              updateUrl({ rsv: null, sch: sid || null });
              setActiveReservationId('');
              if (sid) {
                setSelectedScheduleId(sid);
                setPage('seats');
              } else {
                setPage('home');
              }
            }}
            onCancel={(sid) => {
              updateUrl({ rsv: null, sch: sid || null });
              setActiveReservationId('');
              if (sid) {
                setSelectedScheduleId(sid);
                setPage('seats');
              } else {
                setPage('home');
              }
            }}
            onSuccess={(ticket) => {
              updateUrl({ rsv: null, sch: null });
              setActiveReservationId('');
              setActiveTicket(ticket);
              setPage('bookings');
            }}
          />
        )}

        {page === 'bookings' && (
          user ? (
            <MyBookingsPage
              onViewTicket={(ticket) => setActiveTicket(ticket)}
              onTrack={(code) => {
                setTrackingQuery(code);
                handleNavigate('track');
              }}
            />
          ) : (
            <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-5">
              <div className="aurora-card rounded-2xl p-8 space-y-4">
                <p className="text-sm text-slate-600 dark:text-[#94A3B8]">Sign in to view your bookings and digital QR tickets.</p>
                <button type="button" onClick={() => openAuthModal()} className="aurora-btn-primary px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer">
                  {t('nav.signin')}
                </button>
              </div>
            </div>
          )
        )}

        {page === 'track' && <TrackingPage initialQuery={trackingQuery} />}

        {page === 'dashboard' && user && (
          <UserDashboardPage
            onNavigateBookings={() => handleNavigate('bookings')}
            onNavigateOffers={() => handleNavigate('offers')}
          />
        )}

        {page === 'admin' && <AdminDashboardPage />}
      </main>

      <Footer
        onNavigate={handleNavigate}
        onJumpSection={handleJumpSection}
        onOpenSupport={(topic) => setSupportTopic(topic)}
      />

      <AuthModal />
      <SupportModal
        topic={supportTopic}
        onChangeTopic={(topic) => setSupportTopic(topic)}
        onClose={() => setSupportTopic(null)}
        onNavigate={handleNavigate}
      />
      <TicketModal ticket={activeTicket} onClose={() => setActiveTicket(null)} />
      <TravelHelper onNavigate={handleNavigate} onSelectSchedule={handleSelectSchedule} />
      <ToastContainer />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BusGoShell />
    </AppProvider>
  );
}
