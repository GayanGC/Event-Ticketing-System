import React, { useState, useEffect } from 'react';
import db from '../db';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, CartesianGrid
} from 'recharts';
import { 
  DollarSign, Ticket, TrendingUp, Layers, Activity, 
  MapPin, Clock, ArrowUpRight, Percent
} from 'lucide-react';

function AdminDashboard({ darkMode }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch tickets
  const fetchTickets = async () => {
    try {
      const result = await db.allDocs({ include_docs: true });
      const docs = result.rows.map(row => row.doc);
      // Sort by date descending
      docs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setTickets(docs);
      setLoading(false);
    } catch (err) {
      console.error("Error fetching tickets for dashboard:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();

    // Listen to changes in real-time
    const changes = db.changes({
      since: 'now',
      live: true,
      include_docs: true
    }).on('change', () => {
      fetchTickets();
    }).on('error', (err) => {
      console.error("Dashboard PouchDB sync error:", err);
    });

    return () => changes.cancel();
  }, []);

  // calculations
  const totalTickets = tickets.length;
  const normalCount = tickets.filter(t => t.type === 'Normal').length;
  const vipCount = tickets.filter(t => t.type === 'VIP').length;
  
  // Calculate actual revenue
  const totalRevenue = tickets.reduce((acc, t) => acc + (t.price || 0), 0);
  
  // VIP share percentage
  const vipShare = totalTickets > 0 ? ((vipCount / totalTickets) * 100).toFixed(1) : "0.0";
  
  // Average ticket price
  const avgTicketPrice = totalTickets > 0 ? (totalRevenue / totalTickets).toFixed(2) : "0.00";

  // Gate distributions
  const gateStats = tickets.reduce((acc, ticket) => {
    const gateName = ticket.gate || 'Gate A';
    if (!acc[gateName]) {
      acc[gateName] = { Count: 0, Revenue: 0 };
    }
    acc[gateName].Count += 1;
    acc[gateName].Revenue += ticket.price || 0;
    return acc;
  }, {});

  const gates = ['Gate A', 'Gate B', 'Gate C'];
  const gateData = gates.map(g => ({
    name: g,
    Tickets: gateStats[g]?.Count || 0,
    Revenue: gateStats[g]?.Revenue || 0
  }));

  // Find the top performing gate
  let topGate = "N/A";
  let topGateRevenue = 0;
  gates.forEach(g => {
    const rev = gateStats[g]?.Revenue || 0;
    if (rev > topGateRevenue) {
      topGateRevenue = rev;
      topGate = g;
    }
  });

  // Chart data for ticket types
  const typeData = [
    { name: 'Normal Pass', value: normalCount, color: '#10b981' }, // emerald-500
    { name: 'VIP Pass', value: vipCount, color: '#6366f1' }        // indigo-500
  ];

  // Custom tooltips
  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-xl shadow-xl">
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{payload[0].name}</p>
          <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
            {payload[0].name.includes('Revenue') || payload[0].dataKey === 'Revenue'
              ? `$${payload[0].value.toLocaleString()}`
              : `${payload[0].value} Tickets`}
          </p>
        </div>
      );
    }
    return null;
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 transition-colors duration-300">
        <div className="w-12 h-12 border-4 border-indigo-650 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-500 dark:text-slate-400 mt-4 font-bold text-xs tracking-wider uppercase animate-pulse">Aggregating real-time stats...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 bg-slate-50 dark:bg-slate-950 overflow-y-auto max-w-7xl mx-auto w-full transition-colors duration-300">
      {/* Dashboard Summary Title */}
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span className="w-2.5 h-7 bg-indigo-600 dark:bg-indigo-500 rounded-full"></span>
            Real-Time Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
            Aggregated gateway entries and box office performance
          </p>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-extrabold text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 shadow-sm dark:shadow-none transition-colors duration-300">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          Live updating via PouchDB Changes Feed
        </div>
      </div>

      {/* Stats Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total Revenue */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 relative overflow-hidden group hover:border-emerald-500/30 transition-all duration-300 shadow-sm dark:shadow-none">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Gross Revenue</span>
              <span className="text-2.5xl font-extrabold text-slate-900 dark:text-white">${totalRevenue.toLocaleString()}</span>
            </div>
            <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-600 dark:text-emerald-400">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span className="text-emerald-500 font-bold flex items-center mr-1">
              <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
              100%
            </span>
            local gateway capture
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400"></div>
        </div>

        {/* Tickets Sold */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 relative overflow-hidden group hover:border-indigo-500/30 transition-all duration-300 shadow-sm dark:shadow-none">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Tickets Sold</span>
              <span className="text-2.5xl font-extrabold text-slate-900 dark:text-white">{totalTickets.toLocaleString()}</span>
            </div>
            <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-600 dark:text-indigo-400">
              <Ticket className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-[10px] font-extrabold text-slate-500 dark:text-slate-400 gap-2">
            <span className="bg-emerald-100 dark:bg-emerald-500/15 text-emerald-650 dark:text-emerald-400 px-2.5 py-0.5 rounded-full">
              {normalCount} Normal
            </span>
            <span className="bg-indigo-100 dark:bg-indigo-500/15 text-indigo-650 dark:text-indigo-400 px-2.5 py-0.5 rounded-full">
              {vipCount} VIP
            </span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-purple-500"></div>
        </div>

        {/* VIP Share */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 relative overflow-hidden group hover:border-purple-500/30 transition-all duration-300 shadow-sm dark:shadow-none">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">VIP Ticket Ratio</span>
              <span className="text-2.5xl font-extrabold text-slate-900 dark:text-white">{vipShare}%</span>
            </div>
            <div className="p-3 bg-purple-500/10 rounded-xl text-purple-600 dark:text-purple-400">
              <Percent className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span className="text-purple-600 dark:text-purple-400 font-extrabold mr-1">Avg Price:</span>
            ${avgTicketPrice} per attendee
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-pink-500"></div>
        </div>

        {/* Top Access Gate */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 relative overflow-hidden group hover:border-cyan-500/30 transition-all duration-300 shadow-sm dark:shadow-none">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Top Access Gate</span>
              <span className="text-2.5xl font-extrabold text-cyan-600 dark:text-cyan-400">{topGate}</span>
            </div>
            <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-600 dark:text-cyan-400">
              <MapPin className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span className="text-cyan-600 dark:text-cyan-400 font-bold mr-1">${topGateRevenue.toLocaleString()}</span>
            gross volume scanned
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-500 to-blue-500"></div>
        </div>

      </div>

      {/* Charts Panel Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Sales by Gate Bar Chart (8 cols) */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm dark:shadow-none flex flex-col justify-between transition-colors duration-300">
          <div className="mb-4">
            <h3 className="text-md font-black text-slate-850 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-500" />
              Access Point Distribution (Tickets vs Revenue)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Comparing traffic count and revenue generation at each gate</p>
          </div>

          <div className="w-full h-80 pt-2">
            {totalTickets === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-450 dark:text-slate-650 text-xs">
                No gateway transaction records to graph
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gateData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? "#1e293b" : "#f1f5f9"} />
                  <XAxis dataKey="name" stroke={darkMode ? "#64748b" : "#94a3b8"} fontSize={11} tickLine={false} />
                  <YAxis yAxisId="left" orientation="left" stroke={darkMode ? "#64748b" : "#94a3b8"} fontSize={11} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={11} tickLine={false} tickFormatter={(val) => `$${val}`} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)' }} />
                  <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '11px', color: darkMode ? '#94a3b8' : '#475569' }} />
                  <Bar yAxisId="left" name="Scanned Tickets" dataKey="Tickets" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={45} />
                  <Bar yAxisId="right" name="Gross Revenue ($)" dataKey="Revenue" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={45} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Ticket Type Distribution Pie Chart (4 cols) */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm dark:shadow-none flex flex-col justify-between transition-colors duration-300">
          <div className="mb-4">
            <h3 className="text-md font-black text-slate-850 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-violet-500" />
              Ticket Class Ratio
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Ratio comparison between Normal Pass and VIP Pass sales</p>
          </div>

          <div className="relative w-full h-64 flex items-center justify-center">
            {totalTickets === 0 ? (
              <div className="text-slate-450 dark:text-slate-650 text-xs">
                No tickets captured
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={typeData}
                      cx="50%"
                      cy="48%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {typeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                
                {/* Overlay Text Inside Donut */}
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center mt-[-8px]">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Total</span>
                  <span className="text-2xl font-black text-slate-800 dark:text-white leading-none">{totalTickets}</span>
                </div>
              </>
            )}
          </div>

          {/* Styled Legend Details */}
          <div className="space-y-2 pt-2.5 border-t border-slate-100 dark:border-slate-850">
            <div className="flex justify-between items-center text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span className="font-semibold text-slate-600 dark:text-slate-350">Normal Pass ($50)</span>
              </div>
              <div className="font-bold text-slate-800 dark:text-white">
                {normalCount} <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">({totalTickets > 0 ? ((normalCount/totalTickets)*100).toFixed(0) : 0}%)</span>
              </div>
            </div>
            <div className="flex justify-between items-center text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                <span className="font-semibold text-slate-600 dark:text-slate-350">VIP Pass ($150)</span>
              </div>
              <div className="font-bold text-slate-800 dark:text-white">
                {vipCount} <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">({totalTickets > 0 ? ((vipCount/totalTickets)*100).toFixed(0) : 0}%)</span>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Recent Activity Table log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm dark:shadow-none transition-colors duration-300">
        <div className="flex justify-between items-center pb-3 border-b border-slate-150 dark:border-slate-800 mb-4">
          <div>
            <h3 className="text-md font-black text-slate-850 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-violet-500" />
              Live Gateway Log
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Most recent transactions captured offline by local database</p>
          </div>
          <span className="text-[10px] text-slate-600 dark:text-slate-450 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 font-bold transition-colors duration-300">
            Last 6 Tickets
          </span>
        </div>

        <div className="overflow-x-auto">
          {tickets.length === 0 ? (
            <div className="py-8 text-center text-slate-450 dark:text-slate-600 text-xs">
              No ticket entries recorded in the log yet
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-850 font-bold">
                  <th className="pb-2.5 font-bold uppercase tracking-wider">TICKET ID</th>
                  <th className="pb-2.5 font-bold uppercase tracking-wider">HOLDER NAME</th>
                  <th className="pb-2.5 font-bold uppercase tracking-wider">GATE</th>
                  <th className="pb-2.5 font-bold uppercase tracking-wider">TYPE</th>
                  <th className="pb-2.5 font-bold uppercase tracking-wider">PRICE</th>
                  <th className="pb-2.5 text-right font-bold uppercase tracking-wider">SCAN TIMESTAMP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                {tickets.slice(0, 6).map((ticket) => (
                  <tr key={ticket._id} className="hover:bg-slate-50 dark:hover:bg-slate-950/40 transition-colors">
                    <td className="py-3 font-mono font-extrabold text-slate-500 dark:text-slate-350">{ticket.ticketId}</td>
                    <td className="py-3 font-extrabold text-slate-800 dark:text-slate-200">{ticket.holderName}</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400 font-medium">{ticket.gate}</td>
                    <td className="py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        ticket.type === 'VIP' ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-650 dark:text-indigo-300' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-650 dark:text-emerald-300'
                      }`}>
                        {ticket.type}
                      </span>
                    </td>
                    <td className="py-3 font-bold text-slate-800 dark:text-slate-200">${ticket.price}</td>
                    <td className="py-3 text-right text-slate-450 dark:text-slate-500 font-mono font-medium">
                      {new Date(ticket.createdAt).toLocaleTimeString()} - {new Date(ticket.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

    </div>
  );
}

export default AdminDashboard;
