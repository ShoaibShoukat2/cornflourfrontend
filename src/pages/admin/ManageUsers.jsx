import { useState, useEffect, useContext, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import PaymentProof from '../../components/PaymentProof';
import { AuthContext } from '../../context/AuthContext';

const UserDetail = ({ userId, onBack }) => {
  const { logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const [addAmt, setAddAmt] = useState('');
  const [addRemarks, setAddRemarks] = useState('');
  const [subAmt, setSubAmt] = useState('');
  const [subRemarks, setSubRemarks] = useState('');
  const [withdrawals, setWithdrawals] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [packagePayment, setPackagePayment] = useState(null);
  const [screenshotPreview, setScreenshotPreview] = useState(null);
  const [packageEdit, setPackageEdit] = useState(null);
  const [packageEditScreenshot, setPackageEditScreenshot] = useState(null);
  const [plans, setPlans] = useState([
    { key: 'normal', name: 'Normal' },
    { key: 'super', name: 'Super' },
    { key: 'premium', name: 'Premium' },
    { key: 'high_octane', name: 'High Octane' },
  ]);
  const [loginConfirm, setLoginConfirm] = useState(false);

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/user-full/${userId}/`);
      const { detail, withdrawals: wds, transactions: txs, package_payment } = res.data;
      setData(detail);
      setWithdrawals(wds);
      setTransactions(txs);
      setPackagePayment(package_payment);
      setForm({
        username: detail.username,
        email: detail.email,
        phone: detail.phone || '',
        level: detail.level,
        password: '',
        balance: (detail.wallet.main_balance * 100).toFixed(0),
      });
    } catch { setMsg('Failed to load user'); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchDetail();
      api.get('/auth/plans/').then(res => {
        if (Array.isArray(res.data) && res.data.length) setPlans(res.data);
      }).catch(() => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchDetail]);

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };
  const saveInfo = async () => {
    setSaving(true);
    try {
      const payload = { username: form.username, email: form.email, phone: form.phone, level: form.level, balance: parseFloat(form.balance) / 100 };
      if (form.password) payload.password = form.password;
      await api.post(`/admin/edit-user/${userId}/`, payload);
      flash('✅ User updated'); fetchDetail();
    } catch (e) { flash(e.response?.data?.error || 'Failed'); }
    finally { setSaving(false); }
  };
  const doBlock = async () => { const r = prompt('Block reason:'); if (!r) return; await api.post(`/admin/block-user/${userId}/`, { reason: r }); flash('✅ Blocked'); fetchDetail(); };
  const doUnblock = async () => { await api.post(`/admin/unblock-user/${userId}/`); flash('✅ Unblocked'); fetchDetail(); };
  const doAdd = async () => {
    if (!addAmt || isNaN(addAmt)) return;
    const desc = addRemarks.trim() ? `Admin bonus: ${addRemarks}` : 'Admin bonus: Manual Addition';
    await api.post(`/admin/add-bonus/${userId}/`, { amount: parseFloat(addAmt) / 100, description: desc });
    flash(`✅ Rs ${addAmt} added`); setAddAmt(''); setAddRemarks(''); fetchDetail();
  };
  const doSub = async () => {
    if (!subAmt || isNaN(subAmt)) return;
    const newBal = Math.max(0, data.wallet.main_balance - parseFloat(subAmt) / 100);
    await api.post(`/admin/edit-user/${userId}/`, { balance: newBal });
    const desc = subRemarks.trim() ? `Admin deduct: ${subRemarks}` : 'Admin deduct: Manual Subtraction';
    await api.post(`/admin/add-bonus/${userId}/`, { amount: -(parseFloat(subAmt) / 100), description: desc }).catch(() => {});
    flash(`✅ Rs ${subAmt} deducted`); setSubAmt(''); setSubRemarks(''); fetchDetail();
  };
  const approvePkg = async (id) => { try { await api.post(`/admin/approve-package/${id}/`); flash('✅ Approved'); fetchDetail(); } catch (e) { flash(e.response?.data?.error || 'Failed'); } };
  const rejectPkg = async (id) => { const r = prompt('Reason:') || 'Rejected'; try { await api.post(`/admin/reject-package/${id}/`, { reason: r }); flash('✅ Rejected'); fetchDetail(); } catch { flash('Failed'); } };
  const savePackageEdit = async (event) => {
    event.preventDefault();
    if (!packageEdit) return;
    try {
      const payload = {
        package_name: packageEdit.package_name,
        amount: packageEdit.amount,
        sender_name: packageEdit.sender_name,
        sender_number: packageEdit.sender_number,
      };
      if (packageEditScreenshot) payload.screenshot = packageEditScreenshot;
      await api.post(`/admin/package-payments/${packageEdit.id}/edit/`, payload);
      setPackageEdit(null);
      setPackageEditScreenshot(null);
      flash('✅ Payment request updated');
      fetchDetail();
    } catch (error) {
      flash(error.response?.data?.error || 'Could not update payment request');
    }
  };
  const startPackageEdit = () => {
    setPackageEdit({
      ...packagePayment,
      amount: String(packagePayment.amount ?? ''),
      sender_name: packagePayment.sender_name || '',
      sender_number: packagePayment.sender_number || '',
    });
    setPackageEditScreenshot(null);
  };
  const approveW = async (id) => { const n = prompt('Note (optional):') ?? ''; try { await api.post(`/admin/approve-withdrawal/${id}/`, { note: n }); flash('✅ Approved'); fetchDetail(); } catch (e) { flash(e.response?.data?.error || 'Failed'); } };
  const rejectW = async (id) => { const r = prompt('Reason:'); if (!r) return; try { await api.post(`/admin/reject-withdrawal/${id}/`, { reason: r }); flash('✅ Rejected'); fetchDetail(); } catch { flash('Failed'); } };
  const doLogin = async () => { await logout(); localStorage.setItem('prefill_email', data.email); navigate('/login'); };

  if (loading) return null;
  if (!data) return <div className="text-center text-gray-400 py-10">User not found</div>;
  const w = data.wallet;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-sm font-semibold">← Back</button>
        <h2 className="text-lg font-bold text-gray-800 truncate">{data.username} — {data.email}</h2>
      </div>
      {msg && <div className={`px-4 py-3 rounded-xl text-sm font-semibold border ${msg.includes('✅') ? 'bg-green-50 border-green-300 text-green-700' : 'bg-red-50 border-red-300 text-red-700'}`}>{msg}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[['💰 Balance', `Rs ${(w.main_balance*100).toFixed(0)}`, 'from-orange-500 to-red-500'],
          ['📥 Total Earned', `Rs ${(w.total_earned*100).toFixed(0)}`, 'from-blue-500 to-blue-600'],
          ['💸 Withdrawn', `Rs ${(w.total_withdrawn*100).toFixed(0)}`, 'from-purple-500 to-purple-600'],
          ['🔄 Transactions', data.transaction_count, 'from-green-500 to-green-600']
        ].map(([label, value, color], i) => (
          <div key={i} className={`bg-gradient-to-br ${color} rounded-2xl p-4 text-white`}>
            <p className="text-xs opacity-80 mb-1">{label}</p>
            <p className="text-xl font-black">{value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap gap-2">
        {data.is_active
          ? <button onClick={doBlock} className="bg-red-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-red-600 transition">🚫 Block</button>
          : <button onClick={doUnblock} className="bg-green-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-green-600 transition">✅ Unblock</button>}
        <button onClick={() => setLoginConfirm(true)} className="bg-blue-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-600 transition">👤 Login as User</button>
        <span className={`px-3 py-2 rounded-xl text-xs font-semibold ${data.has_package ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>📦 {data.has_package ? 'Active' : 'No Package'}</span>
        <span className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 text-gray-600">👥 Team: {data.total_team}</span>
        <span className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 text-gray-600">🏷 Level: {data.level}</span>
        <span className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 text-gray-600">📅 {new Date(data.created_at).toLocaleDateString()}</span>
      </div>

      {/* Upliner / Referrer Info */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <p className="admin-detail-heading mb-2">Refer By</p>
        {data.referred_by ? (
          <div className="flex items-center gap-3 bg-blue-50 rounded-xl px-4 py-3">
            <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center text-white font-black text-sm flex-shrink-0">
              {data.referred_by.username.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-gray-800 text-sm">{data.referred_by.username}</p>
              <p className="text-xs text-gray-500">{data.referred_by.email}</p>
            </div>
            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-lg font-semibold">Upliner</span>
          </div>
        ) : (
          <p className="text-sm text-gray-400 bg-gray-50 rounded-xl px-4 py-3">No upliner — Direct registration</p>
        )}
      </div>

      {packagePayment && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="admin-detail-heading mb-3">User Information</p>
          <div className="review-card">
            <div className="review-copy">
              <p className="text-sm font-bold text-gray-800">{data.username}</p>
              <p className="text-xs text-gray-500">{data.email}</p>
              <p className="text-xs text-gray-400 mt-1">Date &amp; Time: {new Date(packagePayment.submitted_at).toLocaleString()}</p>
              {packagePayment.sender_name && <p className="text-xs text-gray-600 mt-1">Sender Name: {packagePayment.sender_name}</p>}
              {packagePayment.sender_number && <p className="text-xs text-gray-600">Sender Number: {packagePayment.sender_number}</p>}
              <p className="admin-detail-heading mt-3">Payment Details</p>
              <p className="text-sm font-bold text-gray-800 mt-2">
                {plans.find(plan => plan.key === packagePayment.package_name)?.name || packagePayment.package_name}
                {' · '}Rs {packagePayment.amount}
              </p>
            </div>
            <div className="review-actions">
              <span className={`px-3 py-1 rounded-full text-xs font-bold text-center ${packagePayment.status==='pending'?'bg-yellow-100 text-yellow-700':packagePayment.status==='approved'?'bg-green-100 text-green-700':'bg-red-100 text-red-700'}`}>{packagePayment.status.toUpperCase()}</span>
              {packagePayment.id && <PaymentProof id={packagePayment.id} />}
              {packagePayment.status !== 'approved' && <button onClick={startPackageEdit} className="review-chip is-detail">View Details</button>}
              {packagePayment.status === 'pending' && (
                <div className="review-pair">
                  <button onClick={() => approvePkg(packagePayment.id)} className="flex-1 bg-green-500 text-white px-3 py-2 rounded-lg text-xs font-bold hover:bg-green-600">Approve</button>
                  <button onClick={() => rejectPkg(packagePayment.id)} className="flex-1 bg-red-500 text-white px-3 py-2 rounded-lg text-xs font-bold hover:bg-red-600">Reject</button>
                </div>
              )}
              {packagePayment.status === 'rejected' && <button onClick={() => approvePkg(packagePayment.id)} className="rounded-lg bg-green-500 px-4 py-2 text-xs font-bold text-white">Re-Approve</button>}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase mb-3">➕ Add Balance (Rs)</p>
          <div className="space-y-2">
            <input type="number" value={addAmt} onChange={e => setAddAmt(e.target.value)} placeholder="Amount in Rs" className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-green-400" />
            <input type="text" value={addRemarks} onChange={e => setAddRemarks(e.target.value)} placeholder="Remarks (e.g. Bonus...)" className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-green-400" />
            <button onClick={doAdd} className="w-full bg-green-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-green-600">Add Balance</button>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase mb-3">➖ Deduct Balance (Rs)</p>
          <div className="space-y-2">
            <input type="number" value={subAmt} onChange={e => setSubAmt(e.target.value)} placeholder="Amount in Rs" className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-red-400" />
            <input type="text" value={subRemarks} onChange={e => setSubRemarks(e.target.value)} placeholder="Remarks (e.g. Penalty...)" className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-red-400" />
            <button onClick={doSub} className="w-full bg-red-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-red-600">Deduct Balance</button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="admin-detail-heading">Earning History ({transactions.length})</p>
        </div>
        {transactions.length === 0 ? <p className="text-sm text-gray-400 text-center py-4">No transactions yet</p> : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {transactions.map(tx => {
              const isPos = tx.amount >= 0;
              const colors = { task:'bg-blue-100 text-blue-700', referral:'bg-purple-100 text-purple-700', commission:'bg-purple-100 text-purple-700', bonus:'bg-green-100 text-green-700', withdrawal:'bg-red-100 text-red-700' };
              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-xl">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${colors[tx.transaction_type]||'bg-gray-100 text-gray-600'}`}>{tx.transaction_type}</span>
                      <p className="text-xs text-gray-500 truncate">{tx.description}</p>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(tx.created_at).toLocaleString()}</p>
                  </div>
                  <p className={`font-black text-sm flex-shrink-0 ${isPos?'text-green-600':'text-red-600'}`}>{isPos?'+':''}Rs {(tx.amount*100).toFixed(0)}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <p className="admin-detail-heading mb-3">Withdraw Details ({withdrawals.length})</p>
        {withdrawals.length === 0 ? <p className="text-sm text-gray-400 text-center py-4">No withdrawals yet</p> : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {withdrawals.map(wd => (
              <div key={wd.id} className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-xl">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-gray-800">Rs {(wd.amount*100).toFixed(0)}</span>
                    <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-lg capitalize">{wd.payment_method}</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${wd.status==='approved'?'bg-green-100 text-green-700':wd.status==='pending'?'bg-yellow-100 text-yellow-700':'bg-red-100 text-red-700'}`}>{wd.status}</span>
                  </div>
                  <p className="text-xs text-gray-700 mt-1 whitespace-pre-wrap">{wd.payment_details}</p>
                  <p className="text-xs text-gray-400">Requested: {new Date(wd.created_at).toLocaleString()}</p>
                  {wd.processed_at && <p className="text-xs text-gray-400">Processed: {new Date(wd.processed_at).toLocaleString()}</p>}
                  {wd.admin_note && <p className="text-xs text-blue-500 italic">Note: {wd.admin_note}</p>}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {wd.status === 'pending' ? <>
                    <button onClick={() => approveW(wd.id)} className="bg-green-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-green-600">✅</button>
                    <button onClick={() => rejectW(wd.id)} className="bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-600">❌</button>
                  </> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <p className="admin-detail-heading mb-4">User Account</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[['Username','username','text'],['Email','email','email'],['Phone','phone','text'],['Level','level','number'],['Balance (Rs)','balance','number'],['New Password','password','password']].map(([label,key,type]) => (
            <div key={key}>
              <label className="text-xs text-gray-500 mb-1 block font-semibold">{label}</label>
              <input type={type} value={form[key]||''} placeholder={key==='password'?'Leave blank to keep':''} onChange={e => setForm({...form,[key]:e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-400 text-sm" />
            </div>
          ))}
        </div>
        <button onClick={saveInfo} disabled={saving} className="mt-4 w-full bg-gradient-to-r from-orange-500 to-red-500 text-white py-3 rounded-xl font-bold text-sm hover:opacity-90 disabled:opacity-60">
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {screenshotPreview && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4" onClick={() => setScreenshotPreview(null)}>
          <div className="bg-white rounded-2xl p-4 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <img src={screenshotPreview} alt="screenshot" className="w-full rounded-xl object-contain max-h-96" />
            <button onClick={() => setScreenshotPreview(null)} className="mt-3 w-full bg-gray-100 text-gray-700 py-2 rounded-xl text-sm font-semibold">Close</button>
          </div>
        </div>
      )}

      {packageEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPackageEdit(null)}>
          <form onSubmit={savePackageEdit} onClick={event => event.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="admin-detail-heading">Edit Payment Request</h2>
            <label className="block text-xs font-semibold text-gray-500">
              Selected Plan
              <select value={packageEdit.package_name}
                onChange={event => setPackageEdit({ ...packageEdit, package_name: event.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800">
                {plans.map(plan => <option key={plan.key} value={plan.key}>{plan.name}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-gray-500">
              Payment Amount (Rs)
              <input type="number" min="0.01" step="0.01" required value={packageEdit.amount}
                onChange={event => setPackageEdit({ ...packageEdit, amount: event.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800" />
            </label>
            <label className="block text-xs font-semibold text-gray-500">
              Sender Name
              <input value={packageEdit.sender_name}
                onChange={event => setPackageEdit({ ...packageEdit, sender_name: event.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800" />
            </label>
            <label className="block text-xs font-semibold text-gray-500">
              Sender Number
              <input value={packageEdit.sender_number}
                onChange={event => setPackageEdit({ ...packageEdit, sender_number: event.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800" />
            </label>
            {(packageEditScreenshot || packageEdit.screenshot) && (
              <img src={packageEditScreenshot || packageEdit.screenshot} alt="Payment proof preview" className="max-h-44 rounded-xl object-contain" />
            )}
            <label className="block text-xs font-semibold text-gray-500">
              Replace Payment Screenshot (optional)
              <input type="file" accept="image/*" className="mt-2 block w-full text-sm"
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 2 * 1024 * 1024) {
                    flash('Screenshot must be 2MB or smaller');
                    event.target.value = '';
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => setPackageEditScreenshot(reader.result);
                  reader.onerror = () => flash('Could not read screenshot');
                  reader.readAsDataURL(file);
                }} />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPackageEdit(null)} className="flex-1 rounded-xl bg-gray-100 py-2.5 text-sm font-bold text-gray-700">Cancel</button>
              <button type="submit" className="flex-1 rounded-xl bg-orange-500 py-2.5 text-sm font-bold text-white">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {loginConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="text-center">
              <p className="font-bold text-gray-800 text-lg">Login as User?</p>
              <p className="text-sm font-semibold text-blue-600 mt-2 bg-blue-50 px-3 py-2 rounded-xl">{data.email}</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setLoginConfirm(false)} className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-semibold text-sm">Cancel</button>
              <button onClick={doLogin} className="flex-1 bg-blue-500 text-white py-3 rounded-xl font-semibold text-sm hover:bg-blue-600">Yes, Go</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
// -- Users List -----------------------------------------------------------------
const ManageUsers = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [message, setMessage] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const search = searchTerm.trim();
      const url = `/admin/users/?page=${page}${search ? `&search=${encodeURIComponent(search)}` : ''}${statusFilter ? `&status=${statusFilter}` : ''}`;
      const res = await api.get(url);
      if (res.data.users) {
        setUsers(res.data.users);
        setTotalPages(res.data.total_pages || 1);
        setTotal(res.data.total || 0);
      } else {
        setUsers(Array.isArray(res.data) ? res.data : []);
        setTotalPages(1);
        setTotal(Array.isArray(res.data) ? res.data.length : 0);
      }
      setMessage('');
    } catch { setMessage('Failed to load users'); }
    finally { setLoading(false); }
  }, [page, searchTerm, statusFilter]);

  useEffect(() => { setPage(1); }, [searchTerm, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(fetchUsers, 400);
    return () => window.clearTimeout(timer);
  }, [fetchUsers]);

  if (selectedUserId) {
    return <UserDetail userId={selectedUserId} onBack={() => { setSelectedUserId(null); fetchUsers(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Manage Users</h1>
        <span className="text-sm text-gray-400">{total} total</span>
      </div>

      {message && (
        <div className="px-4 py-3 rounded-xl text-sm font-semibold border bg-red-50 border-red-300 text-red-700">
          {message}
        </div>
      )}

      <div className="bg-white rounded-xl p-4 shadow-sm">
        <input type="text" placeholder="Search by name, email, or user ID..."
          value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
          className="w-full px-4 py-3 border border-gray-200 rounded-lg bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400 text-sm" />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="mt-3 w-full px-4 py-3 border border-gray-200 rounded-lg bg-white text-gray-900 text-sm">
          <option value="">All members</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {!loading && message && users.length === 0 ? (
        <div className="bg-white rounded-xl p-10 text-center shadow-sm space-y-3">
          <p className="text-gray-500 text-sm">{message}</p>
          <button onClick={fetchUsers} className="px-5 py-2.5 bg-orange-500 text-white rounded-xl text-sm font-semibold">
            Retry
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="md:hidden divide-y divide-gray-100">
            {users.length === 0 ? (
              <p className="text-center text-gray-400 py-8">No users found</p>
            ) : users.map(user => (
              <div key={user.id} className="p-4">
                <div className="review-card">
                  <div className="review-copy">
                    <p className="font-semibold text-gray-800 text-sm">{user.username}</p>
                    <p className="text-xs text-gray-400">{user.email} · ID {user.id}</p>
                    <p className="text-xs text-gray-500 mt-1">Joined {new Date(user.created_at).toLocaleDateString()} · {user.account_status || 'member'}{user.sponsor ? ` · Sponsor ${user.sponsor}` : ''}</p>
                    <p className="text-xs font-bold text-green-600 mt-1">Rs {(user.balance * 100).toFixed(0)} · Direct {user.direct_team || 0}</p>
                  </div>
                  <div className="review-actions">
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold text-center ${user.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {user.is_active ? 'Active' : 'Blocked'}
                    </span>
                    <button type="button" onClick={() => setSelectedUserId(user.id)} className="review-chip is-detail">
                      View Details
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">User</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Email</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Balance</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Action</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr><td colSpan="5" className="px-4 py-8 text-center text-gray-400">No users found</td></tr>
                ) : users.map(user => (
                  <tr key={user.id} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={() => setSelectedUserId(user.id)}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-800 text-sm">{user.username}</p>
                      <p className="text-xs text-gray-400">Level {user.level}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{user.email}</td>
                    <td className="px-4 py-3 text-sm font-bold text-green-600">Rs {(user.balance * 100).toFixed(0)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${user.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {user.is_active ? 'Active' : 'Blocked'}
                      </span>
                    </td>
                    <td className="px-4 py-3 pl-6">
                      <button onClick={e => { e.stopPropagation(); setSelectedUserId(user.id); }}
                        className="review-chip is-detail">
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white rounded-xl px-4 py-3 shadow-sm border border-gray-100">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200 transition disabled:opacity-40 disabled:cursor-not-allowed">
            ← Previous
          </button>
          <span className="text-sm text-gray-600 font-semibold">Page {page} of {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200 transition disabled:opacity-40 disabled:cursor-not-allowed">
            Next →
          </button>
        </div>
      )}
    </div>
  );
};

export default ManageUsers;
