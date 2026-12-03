(() => {
  const $ = id => document.getElementById(id);
  const repo = '/repos/sathishkumar25m/ellaiillakanavugal.com';
  const types = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm'};
  let token = '', previewUrl = '', uploadId = '';
  const status = message => { $('status').textContent = message; };
  async function api(path, method = 'GET', data) {
    const response = await fetch('https://api.github.com' + path, {
      method, cache:'no-store', redirect:'error',
      headers:{Authorization:'Bearer ' + token, Accept:'application/vnd.github+json','Content-Type':'application/json'},
      body:data === undefined ? undefined : JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'GitHub could not complete the request.');
    return result;
  }
  const vaultName = 'eik-owner-connection-v1';
  const bytes = value => Uint8Array.from(atob(value), ch => ch.charCodeAt(0));
  const encode = value => btoa(String.fromCharCode(...new Uint8Array(value)));
  async function vaultKey(password, salt) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  function activationMode(enable) {
    $('activation').hidden = !enable;
    $('token').required = enable;
    $('reconnect').hidden = enable;
    $('unlock').textContent = enable ? 'Activate this browser' : 'Unlock gallery';
  }
  activationMode(!localStorage.getItem(vaultName));
  $('reconnect').onclick = () => activationMode(true);
  $('login').onsubmit = async event => {
    event.preventDefault();
    const button = $('login').querySelector('button');
    button.disabled = true;
    const activate = !$('activation').hidden;
    const password = $('password').value;
    try {
      if ($('owner-id').value.trim().toLowerCase() !== 'sathishkumar25m') throw new Error('Check your owner ID.');
      if (activate) {
        token = $('token').value.trim();
      } else {
        const saved = JSON.parse(localStorage.getItem(vaultName));
        const key = await vaultKey(password, bytes(saved.salt));
        try {
          const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(saved.iv)},key,bytes(saved.data));
          token = new TextDecoder().decode(plaintext);
        } catch { throw new Error('Check your owner password.'); }
      }
      const account = await api('/user');
      if (account.id !== 315311555) throw new Error('Connect the GitHub account that owns this website.');
      const project = await api(repo);
      if (!project.permissions?.push) throw new Error('This account needs write access to the website repository.');
      if (activate) {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await vaultKey(password,salt);
        const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(token));
        localStorage.setItem(vaultName, JSON.stringify({salt:encode(salt),iv:encode(iv),data:encode(encrypted)}));
      }
      $('password').value = '';
      $('token').value = '';
      activationMode(false);
      $('login').hidden = true;
      $('studio').hidden = false;
      $('theme').focus();
      status('Connected as ' + account.login + '.');
      await refreshGallery();
    } catch (error) { token = ''; status(error.message); }
    finally { button.disabled = false; }
  };
  function clearPreview() {
    $('gallery-draft').hidden = true;
    $('preview').replaceChildren();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
  }
  $('disconnect').onclick = () => {
    token = '';
    clearPreview();
    $('upload').reset();
    $('existing-preview').replaceChildren();
    $('published').replaceChildren();
    $('studio').hidden = true;
    $('login').hidden = false;
    $('password').focus();
    status('Disconnected.');
  };
  window.addEventListener('pagehide', () => { if (token) $('disconnect').onclick(); });
  function updateCaption() {
    $('draft-theme').textContent = $('theme').selectedOptions[0].text;
    $('draft-caption').textContent = $('title').value.trim();
  }
  $('title').oninput = updateCaption;
  $('theme').onchange = updateCaption;
  $('file').onchange = () => {
    clearPreview();
    const file = $('file').files[0];
    if (!file) return;
    if (!Object.hasOwn(types,file.type) || !file.size || file.size > 25000000) {
      $('file').value = '';
      status('Choose a supported photo or video under 25 MB.');
      return;
    }
    uploadId = crypto.randomUUID();
    previewUrl = URL.createObjectURL(file);
    const element = document.createElement(file.type.startsWith('video/') ? 'video' : 'img');
    element.controls = true;
    element.playsInline = true;
    element.alt = 'Selected photo preview';
    element.src = previewUrl;
    $('preview').append(element);
    updateCaption();
    $('gallery-draft').hidden = false;
    status('');
  };
  const base64 = file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
  async function gallerySnapshot() {
    const head = await api(repo + '/commits/main');
    const manifest = await api(repo + '/contents/gallery-media.json?ref=' + head.sha);
    const entries = JSON.parse(new TextDecoder().decode(bytes(manifest.content)));
    return {head,entries};
  }
  async function saveGallery(head, entries, mediaChanges, message) {
    const tree = await api(repo + '/git/trees','POST',{base_tree:head.commit.tree.sha,tree:[
      ...mediaChanges,{path:'gallery-media.json',mode:'100644',type:'blob',content:JSON.stringify(entries,null,2)+'\n'}
    ]});
    const commit = await api(repo + '/git/commits','POST',{message,tree:tree.sha,parents:[head.sha]});
    await api(repo + '/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
  }
  let published = [];
  function renderList(entries) {
    published = entries;
    const select = $('published');
    const current = select.value;
    select.replaceChildren(new Option(entries.length ? 'Select a gallery item' : 'Gallery is empty',''));
    for (const entry of entries) {
      const theme = [...$('theme').options].find(option => option.value === entry.category);
      const kind = entry.type === 'video' ? 'Video' : 'Photo';
      select.add(new Option((theme?.text || entry.category) + ' · ' + kind + ' · ' + entry.title, entry.file));
    }
    if (entries.some(item => item.file === current)) select.value = current;
    select.onchange();
  }
  $('published').onchange = () => {
    const item = published.find(entry => entry.file === $('published').value);
    $('existing-preview').replaceChildren();
    if (!item) return;
    const media = document.createElement(item.type === 'video' ? 'video' : 'img');
    media.alt = item.title;
    media.controls = true;
    media.playsInline = true;
    media.preload = 'metadata';
    media.src = 'media/' + encodeURIComponent(item.file);
    $('existing-preview').append(media);
  };
  async function refreshGallery() {
    try { const {entries} = await gallerySnapshot(); if (token) renderList(entries); }
    catch (error) { status('Gallery list could not load. ' + error.message); }
  }
  $('refresh').onclick = refreshGallery;
  function busy(value) {
    for (const control of [...$('upload').elements,...$('manage').elements,$('disconnect')]) control.disabled = value;
  }
  $('manage').onsubmit = async event => {
    event.preventDefault();
    const selected = published.find(item => item.file === $('published').value);
    if (!selected || !window.confirm('Delete “' + selected.title + '” from the public gallery?')) return;
    busy(true);
    try {
      const {head,entries} = await gallerySnapshot();
      const remaining = entries.filter(item => item.file !== selected.file);
      if (remaining.length !== entries.length) {
        // Gallery-owned uploads have UUID filenames. Original site assets can be shared by other sections.
        const mediaChanges = /^[a-f0-9-]{36}\.(jpg|png|webp|mp4|webm)$/.test(selected.file)
          ? [{path:'media/' + selected.file,mode:'100644',type:'blob',sha:null}] : [];
        await saveGallery(head,remaining,mediaChanges,'Remove gallery item: ' + selected.title);
      }
      renderList(remaining);
      status('Removed from gallery. The public gallery updates after deployment.');
    } catch (error) { status('Deletion could not be confirmed. Refresh the gallery list and retry. ' + error.message); }
    finally { busy(false); }
  };
  $('upload').onsubmit = async event => {
    event.preventDefault();
    const file = $('file').files[0], title = $('title').value.trim();
    if (!file || !title) { status('Choose a file and enter a caption.'); return; }
    const name = uploadId + '.' + types[file.type];
    const item = {file:name,title,category:$('theme').value,type:file.type.startsWith('video/') ? 'video' : 'photo'};
    busy(true);
    status('Uploading… Keep this page open.');
    try {
      const {head,entries} = await gallerySnapshot();
      if (!entries.some(entry => entry.file === name)) {
        const blob = await api(repo + '/git/blobs','POST',{encoding:'base64',content:await base64(file)});
        entries.unshift(item);
        await saveGallery(head,entries,[{path:'media/' + name,mode:'100644',type:'blob',sha:blob.sha}],'Add gallery media: ' + title);
      }
      renderList(entries);
      clearPreview();
      $('file').value = '';
      $('title').value = '';
      status('Saved. Your media will appear under ' + $('theme').selectedOptions[0].text + ' after the website deploys.');
    } catch (error) { status('Publish could not be confirmed. ' + error.message + ' You can retry with the same file.'); }
    finally { busy(false); }
  };
})();
