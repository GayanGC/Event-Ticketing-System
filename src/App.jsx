import React, { useState, useEffect } from 'react';
import db from './db';
import AdminDashboard from './components/AdminDashboard';
import MobileScanner from './components/MobileScanner';
import { v4 as uuidv4 } from 'uuid';
import { QRCodeSVG } from 'qrcode.react';

function App() {
  const [tickets, setTickets] = useState([]);
  const [name, setName] = useState('');
  const [type, setType] = useState('Normal');
  const [gate, setGate] = useState('Gate A');
  const [isSaving, setIsSaving] = useState(false);
  const [showAlert, setShowAlert] = useState(false);
  const [alertMsg, setAlertMsg] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());
  const [activeTab, setActiveTab] = useState('pos'); // 'pos', 'dashboard', or 'scanner'
  const [lastPrintedTicket, setLastPrintedTicket] = useState(null); // holds the active printed receipt
  const [darkMode, setDarkMode] = useState(true); // Dark mode state (enabled by default)

  // Update clock every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch all tickets from PouchDB
  const fetchTickets = async () => {
    try {
      const result = await db.allDocs({ include_docs: true });
      const docs = result.rows.map(row => row.doc);
      // Sort newest first
      docs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setTickets(docs);
    } catch (err) {
      console.error("Error fetching tickets from PouchDB:", err);
    }
  };

  useEffect(() => {
    fetchTickets();

    // Listen for PouchDB changes to update UI instantly (offline-first reactive sync)
    const changes = db.changes({
      since: 'now',
      live: true,
      include_docs: true
    }).on('change', () => {
      fetchTickets();
    }).on('error', (err) => {
      console.error("PouchDB live sync error:", err);
    });

    return () => changes.cancel();
  }, []);

  // Expose print trigger function
  const triggerPrint = () => {
    if (window.electronAPI && typeof window.electronAPI.printTicket === 'function') {
      window.electronAPI.printTicket();
    } else {
      window.print();
    }
  };

  const handlePrintTicket = async (e) => {
    e.preventDefault();
    setIsSaving(true);

    const ticketUuid = uuidv4();
    const ticketId = `GP-${ticketUuid.slice(0, 8).toUpperCase()}`;
    const ticketDoc = {
      _id: `ticket_${ticketUuid}`,
      uuid: ticketUuid,
      ticketId,
      holderName: name.trim() || 'Guest',
      type,
      price: type === 'VIP' ? 150 : 50,
      gate,
      createdAt: new Date().toISOString()
    };

    try {
      // Save document to PouchDB
      await db.put(ticketDoc);
      setName('');
      setLastPrintedTicket(ticketDoc); // Update receipt view
      setAlertMsg(`Ticket ${ticketId} printed successfully!`);
      setShowAlert(true);
      setTimeout(() => setShowAlert(false), 4000);

      // Auto-trigger hardware print after component updates layout
      setTimeout(() => {
        triggerPrint();
      }, 150);

    } catch (err) {
      console.error("Failed to write to local PouchDB:", err);
      setAlertMsg("Printing failed! Local DB write error.");
      setShowAlert(true);
      setTimeout(() => setShowAlert(false), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDB = async () => {
    if (window.confirm("CRITICAL ACTION: Are you sure you want to clear all tickets from the local database? This cannot be undone.")) {
      try {
        const result = await db.allDocs();
        await Promise.all(result.rows.map(row => db.remove(row.id, row.value.rev)));
        setAlertMsg("Local database wiped successfully!");
        setShowAlert(true);
        setTimeout(() => setShowAlert(false), 3000);
        setLastPrintedTicket(null);
        fetchTickets();
      } catch (err) {
        console.error("Failed to clear database:", err);
      }
    }
  };

  // Stats calculation
  const vipCount = tickets.filter(t => t.type === 'VIP').length;
  const normalCount = tickets.filter(t => t.type === 'Normal').length;
  const totalRevenue = tickets.reduce((acc, t) => acc + (t.price || 0), 0);

  // Generate dynamic ticket preview serial number
  const previewSerial = "GP-XXXX-XXX";

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col antialiased transition-colors duration-300">
        
        {/* Top Navbar */}
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800/80 px-6 py-4 shadow-sm dark:shadow-none sticky top-0 z-40 transition-colors duration-300">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-4">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-tr from-indigo-600 to-violet-500 p-2.5 rounded-xl shadow-lg shadow-indigo-500/20">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 010 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 010-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375z" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight bg-gradient-to-r from-indigo-600 to-violet-500 dark:from-indigo-400 dark:to-violet-400 bg-clip-text text-transparent">
                  GatePass POS
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Offline-First Gateway Console
                </p>
              </div>
            </div>
            
            {/* Tab Navigation Switches */}
            <div className="flex bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-1 rounded-2xl shadow-inner transition-colors duration-300">
              <button
                onClick={() => setActiveTab('pos')}
                className={`flex items-center gap-2 px-4.5 py-2 rounded-xl font-extrabold text-xs tracking-wider uppercase transition-all duration-200 cursor-pointer ${
                  activeTab === 'pos'
                    ? 'bg-white dark:bg-slate-850 text-indigo-600 dark:text-white shadow-md dark:shadow-none border border-slate-200 dark:border-slate-800/40'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0V12a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 12V5.25" />
                </svg>
                POS
              </button>
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 px-4.5 py-2 rounded-xl font-extrabold text-xs tracking-wider uppercase transition-all duration-200 cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-white dark:bg-slate-850 text-indigo-600 dark:text-white shadow-md dark:shadow-none border border-slate-200 dark:border-slate-800/40'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5M9 11.25v1.5M12 9v3.75m3-6v6" />
                </svg>
                Dashboard
              </button>
              <button
                onClick={() => setActiveTab('scanner')}
                className={`flex items-center gap-2 px-4.5 py-2 rounded-xl font-extrabold text-xs tracking-wider uppercase transition-all duration-200 cursor-pointer ${
                  activeTab === 'scanner'
                    ? 'bg-white dark:bg-slate-850 text-indigo-600 dark:text-white shadow-md dark:shadow-none border border-slate-200 dark:border-slate-800/40'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                </svg>
                Scanner Mode
              </button>
            </div>
            
            {/* Status & Settings controls */}
            <div className="flex items-center gap-3">
              {/* Dark/Light mode switcher */}
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700/60 p-2.5 rounded-xl text-slate-600 dark:text-slate-300 transition-all cursor-pointer"
                title="Toggle Theme"
              >
                {darkMode ? (
                  /* Sun icon for light mode */
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                  </svg>
                ) : (
                  /* Moon icon for dark mode */
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                  </svg>
                )}
              </button>

              <div className="hidden md:block bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 rounded-xl px-4.5 py-1.5 text-right transition-colors duration-300">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Local Time</div>
                <div className="text-xs font-mono font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">{currentTime}</div>
              </div>
              
              <div className="bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 rounded-xl px-4.5 py-1.5 text-right transition-colors duration-300">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Gate Database</div>
                <div className="text-xs font-extrabold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 mt-0.5">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V18m0-7.5v3.75m-16.5-3.75v3.75" />
                  </svg>
                  PouchDB Active
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        {activeTab === 'pos' ? (
          <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 transition-all duration-300">
            
            {/* LEFT COLUMN: Controls & Preview (8 cols) */}
            <section className="lg:col-span-8 flex flex-col gap-6">
              
              {/* Stats Dashboard Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 flex items-center justify-between shadow-sm dark:shadow-none relative overflow-hidden group hover:border-emerald-500/30 transition-all duration-300">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">Standard Tickets</span>
                    <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{normalCount}</span>
                  </div>
                  <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500/20 transition-all duration-300">
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z" />
                    </svg>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500"></div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 flex items-center justify-between shadow-sm dark:shadow-none relative overflow-hidden group hover:border-indigo-500/30 transition-all duration-300">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">VIP Passes</span>
                    <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{vipCount}</span>
                  </div>
                  <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-500/20 transition-all duration-300">
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499c.173-.439.817-.439.99 0l3 7.822 7.822 3.003c.439.172.439.816 0 .988l-7.822 3-3 7.822c-.172.439-.816.439-.988 0l-3-7.822-7.822-3c-.439-.172-.439-.816 0-.988l7.822-3 3-7.822z" />
                    </svg>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-indigo-500"></div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 flex items-center justify-between shadow-sm dark:shadow-none relative overflow-hidden group hover:border-violet-500/30 transition-all duration-300">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">Total Revenue</span>
                    <span className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">${totalRevenue.toLocaleString()}</span>
                  </div>
                  <div className="p-3 bg-violet-500/10 rounded-xl text-violet-600 dark:text-violet-400 group-hover:bg-violet-500/20 transition-all duration-300">
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.214.09c1.46.618 3.111.618 4.57 0l.214-.09V4.82c-1.46-.618-3.111-.618-4.57 0L9 4.91m-1.285 5.386h8.571M5.25 9.75c0-1.875 1.575-3.375 3.525-3.375h6.45c1.95 0 3.525 1.5 3.525 3.375m-13.5 4.5c0 1.875 1.575 3.375 3.525 3.375h6.45c1.95 0 3.525-1.5 3.525-3.375M5.25 9.75V14.25m13.5-4.5V14.25" />
                    </svg>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-violet-500"></div>
                </div>
              </div>

              {/* Form and Preview Split */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Ticket Generator Form */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-sm dark:shadow-none transition-colors duration-300">
                  <h2 className="text-lg font-black text-slate-800 dark:text-white mb-5 flex items-center gap-2">
                    <span className="w-1.5 h-6 bg-indigo-600 dark:bg-indigo-500 rounded-full"></span>
                    Ticket Terminal
                  </h2>

                  <form onSubmit={handlePrintTicket} className="space-y-5">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                        Attendee Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter full name"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-650 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                        Ticket Type / Class
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setType('Normal')}
                          className={`py-3 px-4 rounded-xl border font-bold text-sm tracking-wide transition-all cursor-pointer ${
                            type === 'Normal'
                              ? 'bg-indigo-500/10 border-indigo-500 text-indigo-600 dark:text-indigo-400 shadow-md shadow-indigo-500/5'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          NORMAL ($50)
                        </button>
                        <button
                          type="button"
                          onClick={() => setType('VIP')}
                          className={`py-3 px-4 rounded-xl border font-bold text-sm tracking-wide transition-all cursor-pointer ${
                            type === 'VIP'
                              ? 'bg-violet-500/10 border-violet-500 text-violet-600 dark:text-violet-400 shadow-md shadow-violet-500/5'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          VIP PASS ($150)
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                        Gate Access Point
                      </label>
                      <select
                        value={gate}
                        onChange={(e) => setGate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500/80 transition-all font-medium cursor-pointer"
                      >
                        <option value="Gate A">Gate A - Main Entrance</option>
                        <option value="Gate B">Gate B - East Wing</option>
                        <option value="Gate C">Gate C - VIP Portal</option>
                      </select>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="w-full bg-gradient-to-r from-indigo-650 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white font-bold py-3.5 px-6 rounded-xl shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20 transition-all transform active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.618 0-1.113-.487-1.12-1.106L6.34 18m11.32 0h-11.32M9 10.5h.008v.008H9V10.5zm2.25 0h.008v.008H11.25V10.5zm2.25 0h.008v.008H13.5V10.5zm2.25 0h.008v.008H15.75V10.5zM1.5 10.125C1.5 8.953 2.453 8 3.625 8h16.75C21.547 8 22.5 8.953 22.5 10.125v3c0 1.172-.953 2.125-2.125 2.125H3.625A2.125 2.125 0 011.5 13.125v-3z" />
                        </svg>
                        {isSaving ? "Printing..." : "Print & Save Ticket"}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Dynamic Preview/Receipt Panel */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 flex flex-col justify-between shadow-sm dark:shadow-none relative overflow-hidden transition-colors duration-300">
                  <h2 className="text-lg font-black text-slate-800 dark:text-white mb-5 flex items-center gap-2">
                    <span className="w-1.5 h-6 bg-violet-600 dark:bg-violet-500 rounded-full"></span>
                    {lastPrintedTicket ? "Issued Receipt" : "Ticket Preview"}
                  </h2>

                  {lastPrintedTicket ? (
                    /* SECURE PRINTED RECEIPT VIEW */
                    <div className="flex-1 flex flex-col items-center justify-center p-2 animate-fade-in">
                      <div className="text-center mb-4">
                        <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-3 py-1 rounded-full font-bold uppercase tracking-wider animate-pulse">
                          ✓ Secure Receipt Issued
                        </span>
                      </div>
                      
                      {/* The Printable Ticket Card wrapper */}
                      <div 
                        id="printable-ticket"
                        className={`w-full max-w-[290px] rounded-2xl border overflow-hidden shadow-xl relative transition-all duration-500 ${
                          lastPrintedTicket.type === 'VIP'
                            ? 'bg-gradient-to-b from-indigo-50 dark:from-indigo-950 to-white dark:to-slate-950 border-indigo-200 dark:border-indigo-500/50 shadow-indigo-500/5 dark:shadow-indigo-500/10'
                            : 'bg-gradient-to-b from-emerald-50 dark:from-teal-950 to-white dark:to-slate-950 border-emerald-200 dark:border-emerald-500/40 shadow-emerald-500/5 dark:shadow-emerald-500/10'
                        }`}
                      >
                        {/* Decorative Ticket Notch (blends with page backgrounds) */}
                        <div className="absolute top-1/2 -left-3 w-6 h-6 bg-slate-50 dark:bg-slate-950 rounded-full border-r border-slate-200 dark:border-slate-800 transform -translate-y-1/2"></div>
                        <div className="absolute top-1/2 -right-3 w-6 h-6 bg-slate-50 dark:bg-slate-950 rounded-full border-l border-slate-200 dark:border-slate-800 transform -translate-y-1/2"></div>

                        <div className="p-5 border-b border-dashed border-slate-200 dark:border-slate-800 text-center relative">
                          <span className={`text-[10px] tracking-widest font-extrabold uppercase px-2.5 py-1 rounded-full ${
                            lastPrintedTicket.type === 'VIP' ? 'bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300' : 'bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                          }`}>
                            {lastPrintedTicket.type === 'VIP' ? '★ VIP Pass ★' : 'General Access'}
                          </span>
                          <h3 className="text-base font-black tracking-tight text-slate-850 dark:text-white mt-4 uppercase">
                            SUMMER MUSIC FESTIVAL
                          </h3>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Starlight Amphitheater</p>
                        </div>

                        <div className="p-5 space-y-4 relative">
                          <div>
                            <span className="text-[9px] uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Attendee</span>
                            <span className="text-sm font-bold text-slate-850 dark:text-white truncate block">
                              {lastPrintedTicket.holderName}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[9px] uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Access Point</span>
                              <span className="text-xs font-bold text-slate-850 dark:text-white block">{lastPrintedTicket.gate}</span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Ticket Price</span>
                              <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 block">
                                ${lastPrintedTicket.price}.00
                              </span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex flex-col items-center">
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-350 mb-3">{lastPrintedTicket.ticketId}</span>
                            
                            {/* Centered Secure QR Code */}
                            <div className="bg-white p-2.5 rounded-2xl shadow-md dark:shadow-xl flex items-center justify-center border border-slate-200 dark:border-slate-850 hover:scale-105 transition-all duration-300">
                              <QRCodeSVG
                                value={lastPrintedTicket.uuid}
                                size={120}
                                bgColor={"#ffffff"}
                                fgColor={"#0f172a"}
                                level={"M"}
                                includeMargin={false}
                              />
                            </div>
                            
                            <span className="text-[8px] font-mono text-slate-450 dark:text-slate-500 mt-3 text-center uppercase tracking-wide">
                              Secure Key: {lastPrintedTicket.uuid.slice(0, 18)}...
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      {/* Action buttons under receipt */}
                      <div className="w-full max-w-[290px] flex flex-col gap-2.5 mt-5">
                        <button
                          onClick={triggerPrint}
                          className="w-full bg-gradient-to-r from-indigo-650 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white font-bold py-3 px-5 rounded-xl text-xs tracking-wider uppercase transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.618 0-1.113-.487-1.12-1.106L6.34 18m11.32 0h-11.32M9 10.5h.008v.008H9V10.5zm2.25 0h.008v.008H11.25V10.5zm2.25 0h.008v.008H13.5V10.5zm2.25 0h.008v.008H15.75V10.5zM1.5 10.125C1.5 8.953 2.453 8 3.625 8h16.75C21.547 8 22.5 8.953 22.5 10.125v3c0 1.172-.953 2.125-2.125 2.125H3.625A2.125 2.125 0 011.5 13.125v-3z" />
                          </svg>
                          Print Receipt
                        </button>

                        <button
                          onClick={() => setLastPrintedTicket(null)}
                          className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 font-bold py-3 px-5 rounded-xl border border-slate-250 dark:border-slate-850 text-xs tracking-wider uppercase transition-all shadow-sm active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                          </svg>
                          Print Next Ticket
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* LIVE FORM EDIT PREVIEW VIEW */
                    <div className="flex-1 flex items-center justify-center p-2">
                      <div className={`w-full max-w-[290px] rounded-2xl border overflow-hidden shadow-lg dark:shadow-2xl relative transition-all duration-500 transform hover:scale-102 ${
                        type === 'VIP'
                          ? 'bg-gradient-to-b from-indigo-50 dark:from-indigo-950 to-white dark:to-slate-950 border-indigo-200 dark:border-indigo-500/50 shadow-indigo-500/5'
                          : 'bg-gradient-to-b from-emerald-50 dark:from-teal-950 to-white dark:to-slate-950 border-emerald-200 dark:border-emerald-500/40 shadow-emerald-500/5'
                      }`}>
                        {/* Decorative Ticket Notch */}
                        <div className="absolute top-1/2 -left-3 w-6 h-6 bg-slate-50 dark:bg-slate-950 rounded-full border-r border-slate-200 dark:border-slate-800 transform -translate-y-1/2"></div>
                        <div className="absolute top-1/2 -right-3 w-6 h-6 bg-slate-50 dark:bg-slate-950 rounded-full border-l border-slate-200 dark:border-slate-800 transform -translate-y-1/2"></div>

                        <div className="p-5 border-b border-dashed border-slate-200 dark:border-slate-800 text-center relative">
                          <span className={`text-[10px] tracking-widest font-extrabold uppercase px-2.5 py-1 rounded-full ${
                            type === 'VIP' ? 'bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300' : 'bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                          }`}>
                            {type === 'VIP' ? '★ VIP Pass ★' : 'General Access'}
                          </span>
                          <h3 className="text-base font-black tracking-tight text-slate-850 dark:text-white mt-4 uppercase">
                            SUMMER MUSIC FESTIVAL
                          </h3>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Starlight Amphitheater</p>
                        </div>

                        <div className="p-5 space-y-4 relative">
                          <div>
                            <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-500 block">Attendee</span>
                            <span className="text-sm font-bold text-slate-850 dark:text-white truncate block">
                              {name.trim() || 'Guest / Attendee'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-500 block">Access Point</span>
                              <span className="text-xs font-bold text-slate-850 dark:text-white block">{gate}</span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-500 block">Ticket Price</span>
                              <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 block">
                                ${type === 'VIP' ? '150.00' : '50.00'}
                              </span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex flex-col items-center">
                            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mb-3">{previewSerial}</span>
                            
                            {/* Live Dynamic QR Code Preview */}
                            <div className="bg-white p-2.5 rounded-2xl shadow-sm flex items-center justify-center border border-slate-200 dark:border-slate-800/20 opacity-70">
                              <QRCodeSVG
                                value={`GP-PREVIEW:${type}:${gate}:${name.trim() || 'Guest'}`}
                                size={120}
                                bgColor={"#ffffff"}
                                fgColor={"#0f172a"}
                                level={"M"}
                                includeMargin={false}
                              />
                            </div>
                            
                            <span className="text-[8px] font-mono text-slate-450 dark:text-slate-500 mt-3 text-center uppercase tracking-wide">
                              Dynamic Preview QR
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            </section>

            {/* RIGHT COLUMN: Recent Ticket History (4 cols) */}
            <section className="lg:col-span-4 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-sm dark:shadow-none h-[calc(100vh-140px)] min-h-[500px] transition-colors duration-300">
              <div className="flex justify-between items-center mb-5 pb-2 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-lg font-black text-slate-850 dark:text-white flex items-center gap-2">
                  <span className="w-1.5 h-6 bg-violet-600 dark:bg-violet-500 rounded-full"></span>
                  Recent Prints
                </h2>
                <span className="bg-slate-100 dark:bg-slate-800 text-xs px-2.5 py-1 rounded-full font-mono font-extrabold text-slate-600 dark:text-slate-300 transition-colors duration-300">
                  {tickets.length} total
                </span>
              </div>

              {/* Ticket list */}
              <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 custom-scrollbar">
                {tickets.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-450 dark:text-slate-500 p-4">
                    <svg className="w-12 h-12 mb-3 text-slate-300 dark:text-slate-700" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                    </svg>
                    <p className="text-sm font-bold">No tickets printed yet.</p>
                    <p className="text-xs text-slate-500 dark:text-slate-600 mt-1">Fill the terminal form and click print to output.</p>
                  </div>
                ) : (
                  tickets.slice(0, 30).map((ticket) => (
                    <div
                      key={ticket._id}
                      onClick={() => setLastPrintedTicket(ticket)} // Allow clicking recent tickets to view their receipt!
                      className="bg-slate-50 dark:bg-slate-950/80 border border-slate-150 dark:border-slate-850 hover:border-indigo-500 dark:hover:border-indigo-500/40 hover:bg-white transition-all rounded-xl p-4 flex items-center justify-between gap-3 group relative cursor-pointer shadow-sm dark:shadow-none"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            ticket.type === 'VIP' ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-650 dark:text-indigo-300' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-605 dark:text-emerald-300'
                          }`}>
                            {ticket.type}
                          </span>
                          <span className="text-[10px] font-mono text-slate-450 dark:text-slate-500">
                            {ticket.ticketId}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">{ticket.holderName}</h4>
                        <div className="flex items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          <span>{ticket.gate}</span>
                          <span>•</span>
                          <span>{new Date(ticket.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-extrabold text-slate-855 dark:text-white block">${ticket.price}</span>
                        <span className="text-[9px] text-emerald-600 dark:text-emerald-400 block mt-0.5 uppercase tracking-wider font-bold">Saved</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Database Reset Action */}
              {tickets.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80">
                  <button
                    onClick={handleResetDB}
                    className="w-full bg-slate-50 hover:bg-red-50 dark:bg-slate-950 dark:hover:bg-red-950/20 text-slate-500 hover:text-red-650 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-850 hover:border-red-200 dark:hover:border-red-900/50 rounded-xl py-2.5 text-xs font-bold tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                  </svg>
                    Reset Database Records
                  </button>
                </div>
              )}
            </section>

          </main>
        ) : activeTab === 'dashboard' ? (
          <AdminDashboard darkMode={darkMode} />
        ) : (
          <MobileScanner darkMode={darkMode} />
        )}

        {/* Real-time Notification Banner */}
        {showAlert && (
          <div className="fixed bottom-6 right-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 text-slate-800 dark:text-slate-100 px-5 py-4 rounded-2xl shadow-xl dark:shadow-2xl flex items-center gap-3.5 max-w-sm z-50 animate-bounce transition-colors duration-300">
            <div className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 p-2 rounded-xl border border-emerald-500/20">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">POS Notification</h4>
              <p className="text-sm font-extrabold text-slate-850 dark:text-white mt-0.5">{alertMsg}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
