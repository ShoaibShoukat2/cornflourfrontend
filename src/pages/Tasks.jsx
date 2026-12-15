import { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { Link } from 'react-router-dom';
import api, { readCache } from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { NavIcon } from '../components/NavIcons';
import taskLogo from '../assets/tasklogo.jpeg';

const LEVEL_EARNINGS = [
  { level: 0, earning: 7 },
  { level: 1, earning: 15 },
  { level: 2, earning: 22 },
  { level: 3, earning: 26 },
  { level: 4, earning: 32 },
  { level: 5, earning: 38 },
  { level: 6, earning: 45 },
  { level: 7, earning: 55 },
  { level: 8, earning: 62 },
  { level: 9, earning: 70 },
];

const formatWait = (seconds) => {
  const total = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins > 0) return `${mins}:${secs.toString().padStart(2, '0')}`;
  return `${secs}s`;
};

const orbStyle = (index) => ({
  '--d': `${(index % 5) * 0.38}s`,
  '--hue': `${(index * 32) % 360}deg`,
});

const TaskAura = ({ step, progress }) => (
  <div className="task-orb-stage">
    <span className="task-orb-bloom" />
    <span className="task-orb-warp">
      <span className="task-orb-plasma" />
      <span className="task-orb-plasma task-orb-plasma-hot" />
    </span>
    <span className="task-orb-sheen" />
    <span className="task-orb-sparks" aria-hidden="true">
      <i /><i /><i /><i /><i /><i />
    </span>
    <span className="task-orb-coreglow" />
    {progress != null && <span className="task-orb-meter" style={{ '--p': `${progress}%` }} />}
    <span className="task-orb-bezel">
      <img src={taskLogo} alt="" />
    </span>
    <span className="task-orb-step">{step}</span>
  </div>
);

// ── One glowing task. Orbs stack top to bottom, like the reference. ──────────
const TaskCard = ({ task, index, onDone, currentEarning }) => {
  const [phase, setPhase] = useState('idle');
  const [timeLeft, setTimeLeft] = useState(task.time_required);
  const [verCode, setVerCode] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [earning, setEarning] = useState(null);
  const intervalRef = useRef(null);

  const startTask = async () => {
    if (task.url) window.open(task.url, '_blank');
    setPhase('timer');
    setTimeLeft(Math.max(1, Number(task.time_required) || 60));
    intervalRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(intervalRef.current);
          setPhase(task.verification_code ? 'verify' : 'ready');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    api.post('/tasks/start/', { task_id: task.id }).catch(() => {});
  };

  const completeTask = async () => {
    try {
      const res = await api.post('/tasks/complete/', { task_id: task.id, verification_input: verCode });
      setEarning((res.data.reward * 100).toFixed(0));
      setPhase('done');
      onDone(res.data.new_balance);
    } catch (e) {
      const errText = e.response?.data?.error || e.response?.data?.message || 'Failed to complete task';
      setErrMsg(errText);
      setPhase('error');
    }
  };

  useEffect(() => () => clearInterval(intervalRef.current), []);

  const required = Math.max(1, Number(task.time_required) || 60);
  const progress = Math.min(100, Math.max(0, ((required - timeLeft) / required) * 100));
  const step = index + 1;

  return (
    <article className={`task-orb is-${phase}`} style={orbStyle(index)}>
      <TaskAura step={step} progress={phase === 'timer' ? progress : null} />
      <div className="task-orb-copy">
        <strong>{task.title || `Task ${step}`}</strong>
        <span>{formatWait(required)} · Rs {currentEarning}</span>
        {phase === 'timer' && <em className="task-orb-wait">{formatWait(timeLeft)} left</em>}
        {phase === 'done' && <em className="task-orb-earned">+Rs {earning} earned</em>}
        {phase === 'error' && <em className="task-orb-error">{errMsg}</em>}
      </div>
      <div className="task-orb-action">
        {phase === 'idle' && (
          <button type="button" onClick={startTask} className="lux-claim task-orb-btn">Start Now</button>
        )}
        {phase === 'timer' && (
          <button type="button" className="lux-claim task-orb-btn" disabled>Please wait</button>
        )}
        {phase === 'ready' && (
          <button type="button" onClick={completeTask} className="lux-claim task-orb-btn">Claim Rs {currentEarning}</button>
        )}
        {phase === 'verify' && (
          <>
            <input value={verCode} onChange={(event) => setVerCode(event.target.value)} placeholder="Verification code" className="lux-input" />
            <button type="button" onClick={completeTask} className="lux-claim task-orb-btn">Submit</button>
          </>
        )}
        {phase === 'done' && <span className="task-orb-done">Done</span>}
        {phase === 'error' && (
          <button type="button" onClick={() => { setPhase('idle'); setErrMsg(''); }} className="lux-claim task-orb-btn">Retry</button>
        )}
      </div>
    </article>
  );
};

// ── Main Tasks Page ────────────────────────────────────────────────────────────
const Tasks = () => {
  const { user } = useContext(AuthContext);
  const cachedTasks = readCache('/tasks/');
  const [tasks, setTasks] = useState(Array.isArray(cachedTasks?.tasks) ? cachedTasks.tasks : []);
  const [locked, setLocked] = useState(false);
  const [weeklyLocked, setWeeklyLocked] = useState(false);
  const [weeklyStatus, setWeeklyStatus] = useState(cachedTasks ? {
    weekly_joinings: cachedTasks.weekly_joinings ?? 0,
    weekly_joinings_required: cachedTasks.weekly_joinings_required ?? 1,
    ads_locked: cachedTasks.ads_locked ?? false,
  } : null);
  const [promoCode, setPromoCode] = useState('');
  const [promoMsg, setPromoMsg] = useState('');
  const [refresh, setRefresh] = useState(0);
  const userLevel = user?.level ?? 0;
  const [dailyLimit, setDailyLimit] = useState(cachedTasks?.daily_limit || 0);
  const [completedToday, setCompletedToday] = useState(cachedTasks?.completed_today || 0);
  const [walletBalance, setWalletBalance] = useState(readCache('/wallet/')?.main_balance ?? null);
  const [loadError, setLoadError] = useState(false);

  const fetchWallet = useCallback(async () => {
    try {
      const res = await api.get('/wallet/');
      setWalletBalance(res.data.main_balance);
    } catch {
      setLoadError(true);
    }
  }, []);

  const fetchTasks = useCallback(async () => {
    setLocked(false);
    setWeeklyLocked(false);
    setLoadError(false);
    try {
      const res = await api.get('/tasks/');
      const incomingTasks = Array.isArray(res.data?.tasks) ? res.data.tasks : (Array.isArray(res.data) ? res.data : null);
      if (incomingTasks) {
        setTasks(incomingTasks);
        setDailyLimit(res.data.daily_limit || 0);
        setCompletedToday(res.data.completed_today || 0);
        setWeeklyStatus({
          weekly_joinings: res.data.weekly_joinings ?? 0,
          weekly_joinings_required: res.data.weekly_joinings_required ?? 1,
          ads_locked: res.data.ads_locked ?? false,
        });
      } else {
        setTasks([]);
      }
    } catch (e) {
      const err = e.response?.data;
      if (err?.error === 'package_required') {
        setLocked(true);
      } else if (err?.error === 'weekly_joining_required') {
        setWeeklyLocked(true);
        setWeeklyStatus({
          weekly_joinings: err.weekly_joinings ?? 0,
          weekly_joinings_required: err.weekly_joinings_required ?? 1,
          ads_locked: true,
        });
      } else {
        setLoadError(true);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchTasks();
      fetchWallet();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh, fetchTasks, fetchWallet]);

  const redeemPromo = async () => {
    if (!promoCode.trim()) return;
    try {
      const res = await api.post('/tasks/promo-code/', { code: promoCode });
      setPromoMsg(`✅ Rs ${(res.data.amount * 100).toFixed(0)} added!`);
      setPromoCode('');
    } catch (e) {
      setPromoMsg(e.response?.data?.error || 'Invalid code');
    }
    setTimeout(() => setPromoMsg(''), 3000);
  };

  const taskList = Array.isArray(tasks) ? tasks : [];
  const available = taskList.filter(t => !t.is_completed);
  const completed = taskList.filter(t => t.is_completed);
  const remainingToday = Math.max(0, Number(dailyLimit || 0) - Number(completedToday || 0));
  const visible = available.slice(0, remainingToday);
  const currentEarning = LEVEL_EARNINGS.find(l => l.level === Math.min(userLevel, 9))?.earning || 7;

  if (loadError && taskList.length === 0) return (
    <div className="neon-loading p-4">
      <div className="neon-card p-8 text-center max-w-sm w-full space-y-3">
        <p className="text-white font-semibold">Tasks load nahi hue</p>
        <button onClick={() => setRefresh(r => r + 1)} className="neon-btn text-sm px-5 py-2">Retry</button>
      </div>
    </div>
  );

  if (locked) return (
    <section className="lux-page">
      <div className="lux-empty">
        <h2>Tasks locked</h2>
        <p>Buy a package to unlock tasks and start earning.</p>
        <Link to="/package" className="lux-withdraw">View packages</Link>
      </div>
    </section>
  );

  if (weeklyLocked) return (
    <section className="lux-page">
      <div className="lux-empty">
        <h2>Ads temporarily locked</h2>
        <p>Is hafte {weeklyStatus?.weekly_joinings ?? 0} joining hui hai. Ek naya member package activate karwayein, ads unlock ho jayengi.</p>
        <Link to="/referrals" className="lux-withdraw">Share referral link</Link>
      </div>
    </section>
  );

  const balanceText = walletBalance === null ? '—' : `Rs ${(walletBalance * 100).toFixed(0)}`;

  const joining = weeklyStatus || { weekly_joinings: 0, weekly_joinings_required: 1, ads_locked: false };

  return (
    <section className="lux-page lux-tasks">
      <div className="lux-wrap">
        <header className="lux-page-head">
          <img src={taskLogo} alt="INSTOVA" className="lux-task-mark" />
          <div>
            <h1>Tasks</h1>
            <p>Complete tasks and earn money instantly</p>
          </div>
        </header>

        <section className="lux-balance">
          <span className="lux-balance-crown">
            <svg viewBox="0 0 24 14" aria-hidden="true"><path d="M2 12 L5 4 L9 9 L12 2 L15 9 L19 4 L22 12 Z" /></svg>
            <span className="lux-balance-icon"><NavIcon name="wallet" size={20} /></span>
          </span>
          <div>
            <p className="lux-kicker">Current Balance</p>
            <p className="lux-balance-amt">{balanceText}</p>
          </div>
          <Link to="/wallet" className="lux-withdraw">Withdraw <span aria-hidden="true">›</span></Link>
        </section>

        <p className={`lux-join-pill${joining.ads_locked ? ' is-locked' : ''}`}>
          <span>{joining.ads_locked ? '!' : '✓'}</span>
          Weekly Joining: {joining.weekly_joinings}/{joining.weekly_joinings_required} — {joining.ads_locked ? 'Ads locked' : 'Ads unlocked'}
        </p>

        <section className="lux-stats">
          <article><span className="lux-stat-icon"><NavIcon name="user" size={18} /></span><strong>{visible.length}</strong><span>Available</span></article>
          <article><span className="lux-stat-icon"><NavIcon name="check" size={18} /></span><strong>{completedToday}</strong><span>Done Today</span></article>
          <article><span className="lux-stat-icon"><NavIcon name="clock" size={18} /></span><strong>{dailyLimit}</strong><span>Daily Limit</span></article>
          <article className="lux-stat-gold"><span className="lux-stat-icon"><NavIcon name="coin" size={18} /></span><strong>Rs {(completedToday * currentEarning).toFixed(0)}</strong><span>Earned</span></article>
        </section>

        {visible.length === 0 ? (
          <section className="lux-empty">
            <p>{available.length > 0 ? "Today's task limit is finished" : 'All tasks completed'}</p>
            <span>{available.length > 0 ? 'Your next tasks open tomorrow. New members can complete the tasks allowed by their plan.' : 'Check back later for new tasks'}</span>
          </section>
        ) : (
          <section className="task-room">
            <header className="task-room-label">
              <strong>Task Room</strong>
              <span>Start from the top glow. Each next task sits below it.</span>
            </header>
            <div className="task-room-list">
              {visible.map((task, index) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  index={index}
                  currentEarning={currentEarning}
                  onDone={(newBalance) => {
                    if (newBalance !== undefined) setWalletBalance(newBalance);
                    setRefresh((value) => value + 1);
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {completed.length > 0 && (
          <section className="task-room">
            <header className="task-room-label">
              <strong>Completed</strong>
              <span>Finished tasks stay glowing under the open steps.</span>
            </header>
            <div className="task-room-list">
              {completed.map((task, index) => (
                <article key={task.id} className="task-orb is-complete" style={orbStyle(index + 3)}>
                  <TaskAura step={index + 1} />
                  <div className="task-orb-copy">
                    <strong>{task.title}</strong>
                    <span>Finished</span>
                  </div>
                  <div className="task-orb-action">
                    <span className="task-orb-done">+Rs {currentEarning}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="lux-promo">
          <input value={promoCode} onChange={(event) => setPromoCode(event.target.value)} placeholder="Promo code" className="lux-input" />
          <button type="button" onClick={redeemPromo} className="lux-withdraw">Apply</button>
          {promoMsg && <p>{promoMsg}</p>}
        </section>
      </div>
    </section>
  );
};

export default Tasks;
