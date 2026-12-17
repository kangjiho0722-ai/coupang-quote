'use strict';
(() => {
  const root='https://kangjiho0722-ai.github.io/coupang-quote/kakao/';
  const endpoint='https://script.google.com/macros/s/AKfycbyrujDGnFT3YhI8Y1ke4a5W6g66fcdrweNO_PfN9I-ugaps102YpKqnOF1XObbS7wPfuw/exec';
  const kakaoChatUrl='https://pf.kakao.com/_bKAxeG/chat';
  const pixelId='8733612881750083704';
  const pixelGuardKey='cq_kakao_participation_sent_v1';
  const form=document.querySelector('#seller-form');
  const field=id=>document.getElementById(id);
  const send=field('send'),name=field('name'),phone=field('phone'),notice=field('notice');
  const modal=field('kakao-modal'),modalConfirm=field('kakao-confirm'),modalCancel=field('kakao-cancel');
  let sending=null, retry=null, complete=false, pixel=null, delivered=false, pendingLead=false, lastTrigger=null;
  const live=location.origin+location.pathname===root;

  function hasSessionLead() {
    try { return sessionStorage.getItem(pixelGuardKey)==='1'; } catch (_) { return false; }
  }
  function markSessionLead() {
    try { sessionStorage.setItem(pixelGuardKey,'1'); } catch (_) {}
  }
  function fireParticipationOnce() {
    if (delivered || hasSessionLead()) return;
    if (!pixel) { pendingLead=true; return; }
    delivered=true;
    pendingLead=false;
    markSessionLead();
    try { pixel.participation(); } catch (_) { /* A blocked pixel cannot undo a saved request. */ }
  }
  if (live) {
    const script=document.createElement('script');
    script.async=true;
    script.src='https://t1.kakaocdn.net/kas/static/kp.js';
    script.onload=()=>{
      try { pixel=window.kakaoPixel(pixelId); pixel.pageView(); } catch (_) {}
      if (complete || pendingLead) fireParticipationOnce();
    };
    document.head.append(script);
  }

  const digits=v=>v.replace(/\D/g,'').slice(0,11);
  phone.addEventListener('input',()=>{
    if (phone.selectionStart !== phone.value.length) return;
    const d=digits(phone.value);
    phone.value=d.length<=3?d:d.length<=7?d.slice(0,3)+'-'+d.slice(3):d.slice(0,3)+'-'+d.slice(3,-4)+'-'+d.slice(-4);
  });

  function randomId(){
    const bytes=crypto.getRandomValues(new Uint8Array(24));
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function error(message,target) {
    notice.hidden=false;
    notice.textContent=message;
    if (target) target.focus();
  }
  function clearSubmission() {
    if (!sending) return;
    clearTimeout(sending.timer);
    sending.frame.remove();
    sending.post.remove();
    sending=null;
    for (const control of form.elements) control.disabled=false;
    send.innerHTML='첫 후기 100건 무료 신청하기 <span aria-hidden="true">→</span>';
    form.removeAttribute('aria-busy');
  }
  function notSaved() {
    clearSubmission();
    error('저장 여부를 확인하지 못했습니다. 같은 내용으로 다시 확인하거나 아래 카카오톡 1:1 상담을 이용해 주세요.');
  }
  function ownsFrame(source) {
    for (let i=0;source && i<6;i++) {
      if (source===sending.frame.contentWindow) return true;
      if (source===window) return false;
      try { if(source===source.parent)return false; source=source.parent; } catch (_) { return false; }
    }
    return false;
  }

  window.addEventListener('message',event=>{
    if (!sending || complete || !/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(event.origin)) return;
    const value=event.data;
    if (!ownsFrame(event.source) || !value || value.type!=='coupang-quote-receipt' || value.nonce!==sending.nonce) return;
    if (value.success!==true || typeof value.receipt!=='string' || !/^cq_[a-f0-9]{32}$/.test(value.receipt)) return notSaved();
    complete=true;
    clearSubmission();
    retry=null;
    form.reset();
    field('entry').hidden=true;
    field('done').hidden=false;
    field('done').focus();
    fireParticipationOnce();
  });

  form.addEventListener('submit',e=>{
    e.preventDefault();
    if (sending||complete) return;
    notice.hidden=true;
    if (form.elements.website.value) return error('입력 내용을 확인해주세요.');
    const nameVal=name.value.trim();
    if (!nameVal) return error('성함을 입력해 주세요.',name);
    const tel=digits(phone.value);
    if (!/^01(?:0\d{8}|[16789]\d{7,8})$/.test(tel) || /0{7}$/.test(tel)) return error('연락받을 휴대전화 번호를 확인해 주세요.',phone);
    if (!field('agree').checked) return error('상담 신청을 위해 개인정보 수집·이용에 동의해 주세요.',field('agree'));
    const stageInput=form.querySelector('input[name="stage"]:checked');
    const stageVal=stageInput?stageInput.value:'쿠팡 판매 중';
    const q=new URLSearchParams(location.search);
    const utm=new URLSearchParams();
    for(const key of ['utm_source','utm_medium','utm_campaign','utm_content']){
      const value=q.get(key);
      if (value && /^[a-zA-Z0-9_-]{1,80}$/.test(value)) utm.set(key,value);
    }
    const data={
      company:'미기재(카카오웹)',name:nameVal,email:'',product_url:'',quantity:'',
      phone:tel,inquiry_type:'카카오 웹랜딩 판매자 상담',
      message:'[카카오 비즈보드] 첫 진행 후기 100건 운영비 0원 상담\n판매 상태: '+stageVal,
      page:root,utm:utm.toString(),ua:navigator.userAgent.slice(0,500),
      seller_confirmed:true,privacy_consent:true,website:''
    };
    try {
      const body=JSON.stringify(data);
      if (!retry || retry.body!==body) retry={body,nonce:randomId()};
      const frame=document.createElement('iframe');
      frame.name='seller_'+retry.nonce;
      frame.hidden=true;
      frame.title='견적 상담 저장 확인';
      const post=document.createElement('form');
      post.action=endpoint;
      post.method='post';
      post.target=frame.name;
      post.hidden=true;
      for (const [key,value] of Object.entries({nonce:retry.nonce,payload:retry.body})) {
        const el=document.createElement('input');
        el.type='hidden';el.name=key;el.value=value;post.append(el);
      }
      sending={frame,post,nonce:retry.nonce,timer:setTimeout(notSaved,40000)};
      form.setAttribute('aria-busy','true');
      for (const control of form.elements) control.disabled=true;
      send.textContent='접수 확인 중…';
      document.body.append(frame,post);
      post.submit();
    } catch (_) { notSaved(); }
  });

  function openKakaoModal(triggerEl) {
    lastTrigger=triggerEl||document.activeElement;
    modal.hidden=false;
    modalConfirm.focus();
  }
  function closeKakaoModal() {
    modal.hidden=true;
    if (lastTrigger && typeof lastTrigger.focus==='function') lastTrigger.focus();
  }
  for (const btn of document.querySelectorAll('[data-kakao-trigger]')) {
    btn.addEventListener('click',()=>openKakaoModal(btn));
  }
  modalCancel.addEventListener('click',closeKakaoModal);
  modal.addEventListener('click',e=>{ if (e.target===modal) closeKakaoModal(); });
  document.addEventListener('keydown',e=>{ if (e.key==='Escape' && !modal.hidden) closeKakaoModal(); });
  modalConfirm.addEventListener('click',()=>{
    fireParticipationOnce();
    closeKakaoModal();
    window.open(kakaoChatUrl,'_blank','noopener,noreferrer');
  });
})();
