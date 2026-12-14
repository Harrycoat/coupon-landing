'use strict';
(()=>{
  const $ = id=>document.getElementById(id);
  const form=$('neighborhood-form');
  if (!form) return;
  const region=$('search-region'), keyword=$('search-keyword'), status=$('search-status');
  const button=$('search-submit'), locate=$('use-location'), results=$('local-results');
  let center=null, generation=0, request=null, locationVersion=0;
  const say=message=>{status.textContent=message;};
  function clear() {
    generation++; if(request)request.abort(); request=null;
    button.disabled=false; form.removeAttribute('aria-busy');
    results.replaceChildren(); $('search-map').removeAttribute('src'); $('search-map').hidden=true;
    $('map-empty').hidden=false; $('map-open').hidden=true; $('search-credit').hidden=true;
  }
  region.addEventListener('input',()=>{
    center=null;locationVersion++;locate.disabled=false;clear();
    $('search-location-label').textContent='검색 지역을 직접 입력합니다.';
    say('도시·ZIP 코드와 검색어를 입력한 뒤 검색해 주세요.');
  });
  keyword.addEventListener('input',()=>{clear();say('검색어가 바뀌었습니다. 검색 버튼을 눌러주세요.');});
  locate.addEventListener('click',()=>{
    if(!navigator.geolocation){say('현재 위치를 사용할 수 없습니다. 도시 또는 ZIP 코드를 입력해 주세요.');region.focus();return;}
    clear();center=null;const version=++locationVersion;locate.disabled=true;say('브라우저에서 위치 사용을 허용해 주세요.');
    navigator.geolocation.getCurrentPosition(position=>{
      if(version!==locationVersion)return;
      const {latitude,longitude}=position.coords;
      if(!Number.isFinite(latitude)||!Number.isFinite(longitude)){locate.disabled=false;say('위치를 확인하지 못했습니다. 도시 또는 ZIP 코드를 입력해 주세요.');return;}
      clear();center={latitude,longitude};region.value='';region.placeholder='현재 위치 사용 중 · 입력하면 지역 변경';locate.disabled=false;
      $('search-location-label').textContent='현재 검색 지역: 내 위치 주변 · 도시 입력으로 변경 가능';
      say('현재 위치가 선택됐습니다. 검색어를 입력하고 검색해 주세요.');keyword.focus();
    },()=>{
      if(version!==locationVersion)return;
      locate.disabled=false;center=null;region.placeholder='도시 또는 ZIP 코드 (예: Bakersfield, CA)';
      say('위치를 확인하지 못했습니다. 도시 또는 ZIP 코드를 직접 입력해 주세요.');region.focus();
    },{enableHighAccuracy:false,timeout:10000,maximumAge:0});
  });
  document.querySelectorAll('[data-local-keyword]').forEach(chip=>chip.addEventListener('click',()=>{
    keyword.value=chip.dataset.localKeyword;clear();say('검색어가 선택됐습니다. 지역을 확인하고 검색해 주세요.');keyword.focus();
  }));
  function safeLink(raw) {try{const u=new URL(raw);return u.protocol==='https:' && (/^(www\.)?google\.com$|^maps\.google\.com$|^maps\.app\.goo\.gl$/).test(u.hostname)?u.href:null;}catch{return null;}}
  function addPlace(place){
    const href=safeLink(place.mapsUri);if(!href)return;
    const item=document.createElement('li'),a=document.createElement('a'),name=document.createElement('strong'),address=document.createElement('span');
    a.href=href;a.target='_blank';a.rel='noopener noreferrer';name.textContent=place.name+' ↗';address.textContent=place.address;
    a.append(name,address);item.append(a);
    for(const credit of place.attributions||[]){
      const p=document.createElement('small');p.textContent=credit.provider||'데이터 제공자';
      try{const u=new URL(credit.uri);if(u.protocol==='https:'){const c=document.createElement('a');c.href=u.href;c.target='_blank';c.rel='noopener noreferrer';c.textContent=p.textContent;p.replaceChildren(c);}}catch{}
      item.append(p);
    }
    results.append(item);
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();keyword.value=keyword.value.trim();region.value=region.value.trim();
    if(!form.reportValidity())return;
    if(!center&&!region.value){say('내 위치 사용을 누르거나 도시·ZIP 코드를 입력해 주세요.');region.focus();return;}
    clear();const version=generation,controller=new AbortController();request=controller;
    button.disabled=true;form.setAttribute('aria-busy','true');say('선택한 지역의 매장을 검색하고 있습니다…');
    const input={keyword:keyword.value,...(center?center:{region:region.value})};
    const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const r=await fetch('/api/neighborhood',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',signal:controller.signal});
      let data;try{data=await r.json();}catch{throw Error('검색 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.');}
      if(!r.ok||!data.success)throw Error(data.error||'검색에 실패했습니다. 다시 시도해 주세요.');
      if(version!==generation)return;
      (data.places||[]).forEach(addPlace);
      if(!results.childElementCount){say('이 검색에서 찾은 매장이 없습니다. 지역이나 검색어를 바꿔보세요.');return;}
      $('search-credit').hidden=false;
      const map=new URL('https://www.google.com/maps');
      map.searchParams.set('q',input.keyword+(input.region?' in '+input.region:''));
      if(!input.region){map.searchParams.set('ll',input.latitude+','+input.longitude);map.searchParams.set('z','13');}
      const open=$('map-open');open.href=map.href;open.hidden=false;
      // Google hosts the map and its attribution; never draw Places data on a third-party map.
      map.searchParams.set('output','embed');$('search-map').src=map.href;$('search-map').hidden=false;$('map-empty').hidden=true;
      $('search-location-label').textContent=input.region?'현재 검색 지역: '+input.region:'현재 검색 지역: 내 위치 주변 · 결과는 주변 지역을 포함할 수 있습니다.';
      say('검색 결과 '+results.childElementCount+'곳 · 최대 5곳의 표본이며 실제 Google 검색 순위가 아닙니다.');
    }catch(e){if(version===generation)say(e.name==='AbortError'?'검색 시간이 초과됐습니다. 다시 검색해 주세요.':e.message);}
    finally{clearTimeout(timer);if(version===generation){button.disabled=false;form.removeAttribute('aria-busy');request=null;}}
  });
})();
