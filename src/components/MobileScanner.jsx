import React, { useState, useEffect, useRef } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import db from '../db';

function MobileScanner({ darkMode }) {
  const [scanState, setScanState] = useState('scanning'); // 'scanning', 'success', 'error'
  const [scanResult, setScanResult] = useState(null); // ticket doc or raw decoded string
  const [errorMsg, setErrorMsg] = useState('');
  const scannerRef = useRef(null);

  const startScanner = () => {
    setScanResult(null);
    setErrorMsg('');
    setScanState('scanning');
  };

  useEffect(() => {
    if (scanState !== 'scanning') return;

    // Initialize html5-qrcode scanner
    // Bind to the div with id "reader"
    const scanner = new Html5QrcodeScanner(
      "reader",
      { 
        fps: 15, 
        qrbox: (width, height) => {
          const size = Math.min(width, height) * 0.7;
          return { width: size, height: size };
        },
        aspectRatio: 1.0,
        showTorchButtonIfSupported: true
      },
      /* verbose= */ false
    );

    scanner.render(
      async (decodedText) => {
        // Clear scanner immediately on detection to stop camera and save mobile power
        try {
          await scanner.clear();
        } catch (err) {
          console.warn("Failed to clear scanner on success capture:", err);
        }
        
        handleQRCodeScanned(decodedText);
      },
      (error) => {
        // Silent catch: html5-qrcode throws errors for frames where a QR code is not detected
      }
    );

    scannerRef.current = scanner;

    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(err => {
          console.warn("Cleanup scanner clear failed:", err);
        });
      }
    };
  }, [scanState]);

  const handleQRCodeScanned = async (decodedText) => {
    const rawValue = decodedText.trim();

    try {
      let ticketDoc = null;

      // 1. Try direct lookup by document ID
      try {
        ticketDoc = await db.get(`ticket_${rawValue}`);
      } catch (err) {
        // ID lookup failed, find by searching uuid or ticketId fields
        const result = await db.allDocs({ include_docs: true });
        const match = result.rows.find(row => 
          row.doc.uuid === rawValue || 
          row.doc.ticketId === rawValue
        );
        if (match) {
          ticketDoc = match.doc;
        }
      }

      // 2. If ticket does not exist
      if (!ticketDoc) {
        setScanResult(rawValue);
        setErrorMsg("TICKET NOT FOUND: This credential is not in our local database check-in database.");
        setScanState('error');
        return;
      }

      // 3. If ticket exists but was already scanned
      if (ticketDoc.scannedCount && ticketDoc.scannedCount > 0) {
        setScanResult(ticketDoc);
        setErrorMsg(`ALREADY CHECKED IN: Ticket was validated on ${new Date(ticketDoc.scannedAt).toLocaleTimeString()}`);
        setScanState('error');
        return;
      }

      // 4. Valid check-in: Update ticket record
      const updatedDoc = {
        ...ticketDoc,
        scannedAt: new Date().toISOString(),
        scannedCount: (ticketDoc.scannedCount || 0) + 1
      };

      await db.put(updatedDoc);
      setScanResult(updatedDoc);
      setScanState('success');

    } catch (err) {
      console.error("Local database query check-in failed:", err);
      setScanResult(rawValue);
      setErrorMsg(`Offline DB Error: Failed to write check-in record. (${err.message})`);
      setScanState('error');
    }
  };

  return (
    <div className="max-w-md w-full mx-auto p-4 flex-1 flex flex-col justify-center transition-colors duration-300">
      
      {/* SCANNING ACTIVE LAYER */}
      {scanState === 'scanning' && (
        <div className="flex flex-col items-center">
          <div className="text-center mb-6">
            <span className="bg-indigo-100 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 max-w-max mx-auto shadow-sm dark:shadow-none">
              <span className="w-2.5 h-2.5 bg-indigo-650 dark:bg-indigo-500 rounded-full animate-ping"></span>
              Live Gate Camera active
            </span>
            <h2 className="text-xl font-black text-slate-850 dark:text-white mt-4">Scan Ticket QR Code</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-[280px] mx-auto">
              Point your phone's camera at the printed event receipt QR code to check in the attendee.
            </p>
          </div>

          {/* HTML5 QrCode Scanner Mountpoint */}
          <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-3xl overflow-hidden shadow-md dark:shadow-none p-4 relative">
            <div id="reader" className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-850 bg-slate-100 dark:bg-slate-950"></div>
          </div>
        </div>
      )}

      {/* ACCESS GRANTED (SUCCESS) */}
      {scanState === 'success' && scanResult && (
        <div className="bg-white dark:bg-emerald-950/15 border border-emerald-250 dark:border-emerald-500/30 rounded-3xl p-6 shadow-md dark:shadow-none text-center animate-fade-in">
          <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20 mb-5 border-4 border-emerald-200 dark:border-emerald-400/20">
            <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
          
          <h2 className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-wide uppercase">Access Granted</h2>
          <p className="text-[10px] text-slate-450 dark:text-slate-500 font-mono mt-1">UUID: {scanResult.uuid}</p>

          {/* Ticket Information Card */}
          <div className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-850 rounded-2xl p-4 mt-6 text-left space-y-3.5 shadow-inner">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800/85 pb-2.5">
              <div>
                <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block">Ticket Class</span>
                <span className={`text-xs font-extrabold uppercase px-2.5 py-0.5 rounded-full mt-0.5 inline-block ${
                  scanResult.type === 'VIP' ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-650 dark:text-indigo-300' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-650 dark:text-emerald-300'
                }`}>
                  {scanResult.type} Pass
                </span>
              </div>
              <div className="text-right">
                <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-555 block">Ticket ID</span>
                <span className="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-200">{scanResult.ticketId}</span>
              </div>
            </div>

            <div>
              <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block font-bold">Attendee Name</span>
              <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5">{scanResult.holderName}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
              <div>
                <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block">Access Point</span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-350 block mt-0.5">{scanResult.gate}</span>
              </div>
              <div>
                <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block">Check-in Time</span>
                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                  {new Date(scanResult.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={startScanner}
            className="w-full mt-6 bg-gradient-to-r from-indigo-650 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white font-bold py-3.5 px-6 rounded-2xl shadow-md shadow-indigo-500/10 transition-all active:scale-95 cursor-pointer uppercase text-xs tracking-wider"
          >
            Scan Next Ticket
          </button>
        </div>
      )}

      {/* ACCESS DENIED (ERROR) */}
      {scanState === 'error' && (
        <div className="bg-white dark:bg-red-950/15 border border-red-250 dark:border-red-500/30 rounded-3xl p-6 shadow-md dark:shadow-none text-center animate-fade-in">
          <div className="w-20 h-20 bg-red-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-red-500/20 mb-5 border-4 border-red-200 dark:border-red-400/20">
            <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          
          <h2 className="text-2xl font-black text-red-650 dark:text-red-450 tracking-wide uppercase">Access Denied</h2>
          <p className="text-xs text-red-700 dark:text-red-300 font-extrabold mt-3.5 max-w-[280px] mx-auto leading-relaxed">
            {errorMsg}
          </p>

          {/* Ticket Information Card if known */}
          {scanResult && typeof scanResult === 'object' && (
            <div className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-850 rounded-2xl p-4 mt-6 text-left space-y-3.5 opacity-60">
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800/85 pb-2.5">
                <div>
                  <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block">Ticket Class</span>
                  <span className={`text-xs font-extrabold uppercase px-2.5 py-0.5 rounded-full mt-0.5 inline-block ${
                    scanResult.type === 'VIP' ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-650 dark:text-indigo-300' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-650 dark:text-emerald-300'
                  }`}>
                    {scanResult.type} Pass
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-555 block">Ticket ID</span>
                  <span className="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-200">{scanResult.ticketId}</span>
                </div>
              </div>

              <div>
                <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block font-bold">Attendee Name</span>
                <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5">{scanResult.holderName}</span>
              </div>
            </div>
          )}

          {/* Raw string if unknown */}
          {scanResult && typeof scanResult === 'string' && (
            <div className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-850 rounded-2xl p-4 mt-6 text-left">
              <span className="text-[9px] uppercase tracking-wider text-slate-450 dark:text-slate-550 block font-bold">Decoded QR Text</span>
              <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-350 break-all block mt-1">{scanResult}</span>
            </div>
          )}

          <button
            onClick={startScanner}
            className="w-full mt-6 bg-gradient-to-r from-indigo-650 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white font-bold py-3.5 px-6 rounded-2xl shadow-md transition-all active:scale-95 cursor-pointer uppercase text-xs tracking-wider"
          >
            Try Scanning Again
          </button>
        </div>
      )}

    </div>
  );
}

export default MobileScanner;
