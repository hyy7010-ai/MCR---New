import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useMode } from '../contexts/ModeContext';
import { useAuth } from '../contexts/AuthContext';
import { getActiveChurchId } from '../lib/permissions';
import { logActivity } from '../services/activityService';
import { motion, AnimatePresence } from 'motion/react';

export default function Giving() {
  const { t } = useLanguage();
  const { mode } = useMode();
  const { profile, church } = useAuth();
  const activeChurchId = getActiveChurchId(profile, church);
  const churchKey = (base: string) => `${base}_${activeChurchId || 'demo'}`;

  const _log = (action: string, target: string, _type?: string, note?: string) =>
    logActivity({ churchId: activeChurchId || '', userId: profile?.id || '', userName: profile?.full_name || 'User', userRole: profile?.role || 'Member', action, target, type: 'Resource', note });

  // Member State
  const [amount, setAmount] = useState('50');
  const [customAmount, setCustomAmount] = useState('');
  const [copiedField, setCopiedField] = useState('');

  // Manager State — per-church bank details, persisted to church-specific localStorage
  const [bsb, setBsb] = useState('062-123');
  const [accNo, setAccNo] = useState('1029 3847');
  const [applePayEnabled, setApplePayEnabled] = useState(true);
  const [googlePayEnabled, setGooglePayEnabled] = useState(true);
  const [paymentUrl, setPaymentUrl] = useState('');

  // Load this church's giving settings on mount / church switch
  useEffect(() => {
    try {
      const saved = localStorage.getItem(churchKey('giving_settings'));
      if (saved) {
        const s = JSON.parse(saved);
        if (s.bsb !== undefined) setBsb(s.bsb);
        if (s.accNo !== undefined) setAccNo(s.accNo);
        if (s.applePayEnabled !== undefined) setApplePayEnabled(s.applePayEnabled);
        if (s.googlePayEnabled !== undefined) setGooglePayEnabled(s.googlePayEnabled);
        if (s.paymentUrl !== undefined) setPaymentUrl(s.paymentUrl);
      }
    } catch {}
  }, [activeChurchId]);

  // Save giving settings whenever manager changes them
  const saveGivingSettings = (updates: Partial<{ bsb: string; accNo: string; applePayEnabled: boolean; googlePayEnabled: boolean; paymentUrl: string }>) => {
    const current = { bsb, accNo, applePayEnabled, googlePayEnabled, paymentUrl, ...updates };
    localStorage.setItem(churchKey('giving_settings'), JSON.stringify(current));
    if ('bsb' in updates || 'accNo' in updates) {
      _log('Updated bank details', 'BSB/Account', 'update');
    }
    if ('paymentUrl' in updates) {
      _log('Updated payment URL', updates.paymentUrl || '', 'update');
    }
    if ('applePayEnabled' in updates) {
      _log('Toggled Apple Pay', updates.applePayEnabled ? 'enabled' : 'disabled', 'update');
    }
    if ('googlePayEnabled' in updates) {
      _log('Toggled Google Pay', updates.googlePayEnabled ? 'enabled' : 'disabled', 'update');
    }
  };

  // Open payment URL with optional amount appended
  const handlePayClick = () => {
    if (!paymentUrl) return;
    const selectedAmount = customAmount || amount;
    let url = paymentUrl.trim();
    // Append amount as query param if URL supports it (Stripe payment links use ?prefilled_amount, PayPal.me uses /amount)
    if (selectedAmount) {
      if (url.includes('paypal.me/')) {
        url = url.replace(/\/$/, '') + '/' + selectedAmount;
      } else if (url.includes('buy.stripe.com') || url.includes('stripe.com')) {
        const sep = url.includes('?') ? '&' : '?';
        url = url + sep + 'prefilled_amount=' + (Number(selectedAmount) * 100);
      }
      // For other processors, just open the URL as-is
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const amounts = ['20', '50', '100', '200'];

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const MemberView = () => (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="w-full max-w-lg rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-8 shadow-xl shadow-primary/5"
    >
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-secondary-container/30 text-secondary border border-secondary/10">
          <span className="material-symbols-outlined text-3xl filled">favorite</span>
        </div>
        <h1 className="font-headline-md text-on-surface">{t('giveTithes')}</h1>
        <p className="mt-2 font-body-md text-on-surface-variant">"{t('giveDesc')}" - 2 Cor 9:7</p>
      </div>

      <div className="mb-8 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {amounts.map(amt => (
            <button
              key={amt}
              onClick={() => { setAmount(amt); setCustomAmount(''); }}
              className={`rounded-xl py-3 font-button text-lg transition-all ${
                amount === amt
                  ? 'bg-primary text-on-primary shadow-md shadow-primary/20'
                  : 'border-2 border-surface-container bg-surface text-on-surface hover:border-primary/50'
              }`}
            >
              ${amt}
            </button>
          ))}
        </div>

        <div className="relative mt-2">
          <span className="absolute inset-y-0 left-0 flex items-center pl-4 font-body-lg text-outline">$</span>
          <input
            type="number"
            placeholder={t('customAmount')}
            value={customAmount}
            onChange={(e) => {
              setCustomAmount(e.target.value);
              setAmount('');
            }}
            className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest py-3 pl-8 pr-4 font-body-lg text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      <div className="mb-8 flex flex-col gap-3">
        {paymentUrl ? (
          <>
            <button
              onClick={handlePayClick}
              disabled={!applePayEnabled}
              className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 font-button text-white transition-opacity ${applePayEnabled ? 'bg-black hover:opacity-90 cursor-pointer' : 'bg-black/40 cursor-not-allowed'}`}
            >
              <span className="material-symbols-outlined">payments</span>
              {t('payApple')}
            </button>
            <button
              onClick={handlePayClick}
              disabled={!googlePayEnabled}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border border-outline-variant py-3.5 font-button text-black transition-colors ${googlePayEnabled ? 'bg-white hover:bg-stone-50 cursor-pointer' : 'bg-stone-100 text-stone-400 cursor-not-allowed'}`}
            >
              <span className="material-symbols-outlined">g_mobiledata</span>
              {t('payGoogle')}
            </button>
            <p className="text-center font-label-sm text-outline mt-1">
              <span className="material-symbols-outlined text-[13px] align-middle mr-1">lock</span>
              {t('payRedirectNote')}
            </p>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-outline-variant/60 bg-surface-container-low/50 py-5 text-center">
            <span className="material-symbols-outlined text-2xl text-outline/50 block mb-1">payment</span>
            <p className="font-label-sm text-outline">{t('payNotConfigured')}</p>
          </div>
        )}
      </div>

      <div className="relative mb-6 flex items-center">
        <div className="flex-grow border-t border-outline-variant/40"></div>
        <span className="mx-4 flex-shrink-0 font-label-sm text-outline">{t('manualBank')}</span>
        <div className="flex-grow border-t border-outline-variant/40"></div>
      </div>

      <div className="rounded-xl border border-surface-container-highest bg-surface-container-low p-5">
         <div className="flex items-center justify-between mb-3">
           <span className="font-label-sm text-outline">{t('accountName')}</span>
           <span className="font-body-md font-medium text-on-surface">Grace Community Inc</span>
         </div>
         
         <div className="flex items-center justify-between mb-3">
           <span className="font-label-sm text-outline">{t('bsb')}</span>
           <div className="flex items-center gap-2">
             <span className="font-body-md font-medium text-on-surface">{bsb}</span>
             <button 
               onClick={() => copyToClipboard(bsb, 'bsb')}
               className="flex h-6 w-6 items-center justify-center rounded bg-surface border border-outline-variant/50 text-outline hover:text-primary hover:border-primary/50 transition-colors"
               title="Copy BSB"
             >
               <span className="material-symbols-outlined text-[14px]">
                 {copiedField === 'bsb' ? 'check' : 'content_copy'}
               </span>
             </button>
           </div>
         </div>
         
         <div className="flex items-center justify-between">
           <span className="font-label-sm text-outline">{t('giveAccountNumber')}</span>
           <div className="flex items-center gap-2">
             <span className="font-body-md font-medium text-on-surface">{accNo}</span>
             <button 
               onClick={() => copyToClipboard(accNo.replace(/\s/g, ''), 'account')}
               className="flex h-6 w-6 items-center justify-center rounded bg-surface border border-outline-variant/50 text-outline hover:text-primary hover:border-primary/50 transition-colors"
               title="Copy Account Number"
             >
               <span className="material-symbols-outlined text-[14px]">
                 {copiedField === 'account' ? 'check' : 'content_copy'}
               </span>
             </button>
           </div>
         </div>
      </div>
    </motion.div>
  );

  const ManagerView = () => (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="mx-auto flex max-w-[1400px] w-full flex-col gap-8 p-6 md:p-12 items-center"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 w-full">
         <div className="rounded-[48px] border border-outline-variant/30 bg-white p-10 shadow-2xl shadow-black/5">
            <div className="flex items-center gap-4 mb-8">
               <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl">account_balance</span>
               </div>
               <div>
                  <h3 className="font-serif text-xl font-black text-on-surface">{t('configGateways')}</h3>
                  <p className="text-[10px] font-black uppercase tracking-widest text-outline">Banking & Infrastructure</p>
               </div>
            </div>

            <div className="space-y-6">
               <div className="flex flex-col gap-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-outline ml-4">{t('bsbLabel')}</label>
                  <input 
                    type="text" 
                    value={bsb} 
                    onChange={e => { setBsb(e.target.value); saveGivingSettings({ bsb: e.target.value }); }}
                    className="w-full rounded-2xl border-2 border-transparent bg-surface-container-low py-4 px-6 font-bold outline-none focus:border-primary/30 focus:bg-white transition-all shadow-inner"
                  />
               </div>
               <div className="flex flex-col gap-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-outline ml-4">{t('accNoLabel')}</label>
                  <input 
                    type="text" 
                    value={accNo} 
                    onChange={e => { setAccNo(e.target.value); saveGivingSettings({ accNo: e.target.value }); }}
                    className="w-full rounded-2xl border-2 border-transparent bg-surface-container-low py-4 px-6 font-bold outline-none focus:border-primary/30 focus:bg-white transition-all shadow-inner"
                  />
               </div>
            </div>
         </div>

         <div className="rounded-[48px] border border-outline-variant/30 bg-white p-10 shadow-2xl shadow-black/5">
            <div className="flex items-center gap-4 mb-8">
               <div className="w-12 h-12 rounded-2xl bg-secondary/10 text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl">tap_and_play</span>
               </div>
               <div>
                  <h3 className="font-serif text-xl font-black text-on-surface">{t('mobilePayments')}</h3>
                  <p className="text-[10px] font-black uppercase tracking-widest text-outline">Fast-Check Configuration</p>
               </div>
            </div>

            <div className="space-y-4">
               {/* Payment Link URL */}
               <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-outline ml-1">{t('paymentLinkLabel')}</label>
                  <input
                    type="url"
                    value={paymentUrl}
                    onChange={e => { setPaymentUrl(e.target.value); saveGivingSettings({ paymentUrl: e.target.value }); }}
                    placeholder={t('paymentLinkPlaceholder')}
                    className="w-full rounded-2xl border-2 border-transparent bg-surface-container-low py-3.5 px-5 font-mono text-sm outline-none focus:border-primary/30 focus:bg-white transition-all shadow-inner"
                  />
                  <p className="text-[10px] text-outline ml-1">{t('paymentLinkNote')}</p>
               </div>

               <div className="border-t border-outline-variant/20 pt-4">
                 {[
                   { name: 'Apple Pay', enabled: applePayEnabled, setter: setApplePayEnabled, icon: 'payments' },
                   { name: 'Google Pay', enabled: googlePayEnabled, setter: setGooglePayEnabled, icon: 'g_mobiledata' }
                 ].map(pay => (
                   <div key={pay.name} className="flex items-center justify-between p-5 rounded-3xl bg-surface-container-low/50 border border-outline-variant/10 group/toggle mb-3">
                      <div className="flex items-center gap-4">
                         <span className="material-symbols-outlined text-outline group-hover/toggle:text-primary transition-colors">{pay.icon}</span>
                         <div>
                           <span className="text-sm font-black text-on-surface uppercase tracking-widest">{pay.name}</span>
                           <p className="text-[10px] text-outline mt-0.5">{pay.enabled ? 'Shown to members' : 'Hidden from members'}</p>
                         </div>
                      </div>
                      <button
                        onClick={() => {
                          const newVal = !pay.enabled;
                          pay.setter(newVal);
                          saveGivingSettings(pay.name === 'Apple Pay' ? { applePayEnabled: newVal } : { googlePayEnabled: newVal });
                        }}
                        className={`w-14 h-8 rounded-full relative transition-all duration-300 shadow-inner flex-shrink-0 ${pay.enabled ? 'bg-primary' : 'bg-outline-variant'}`}
                      >
                        <div className={`absolute top-1.5 w-5 h-5 rounded-full bg-white shadow-md transition-all duration-300 ${pay.enabled ? 'right-1.5' : 'left-1.5'}`}></div>
                      </button>
                   </div>
                 ))}
               </div>

               <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 mt-2">
                  <p className="text-[10px] font-medium text-amber-700 text-center">
                    💡 Paste your Stripe Payment Link, PayPal.me, or Square URL above. Members are redirected when they tap Pay.
                  </p>
               </div>
            </div>
         </div>
      </div>
    </motion.div>
  );

  return (
    <div className="w-full bg-surface py-12 flex justify-center">
      <AnimatePresence mode="wait">
        {mode === 'Manager' ? (
          <React.Fragment key="manager">
            {ManagerView()}
          </React.Fragment>
        ) : (
          <React.Fragment key="member">
            {MemberView()}
          </React.Fragment>
        )}
      </AnimatePresence>
    </div>
  );
}
