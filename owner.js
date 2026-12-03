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
  $('login').onsubmit = async event => {
    event.preventDefault();
    const button = $('login').querySelector('button');
    button.disabled = true;
    token = $('token').value.trim();
    try {
      const account = await api('/user');
      if (account.id !== 315311555) throw new Error('Connect the GitHub account that owns this website.');
      const project = await api(repo);
      if (!project.permissions?.push) throw new Error('This account needs write access to the website repository.');
      $('token').value = '';
      $('login').hidden = true;
      $('studio').hidden = false;
      $('theme').focus();
      status('Connected as ' + account.login + '.');
    } catch (error) { token = ''; status(error.message); }
    finally { button.disabled = false; }
  };
  function clearPreview() {
    $('preview').replaceChildren();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
  }
  $('disconnect').onclick = () => {
    token = '';
    clearPreview();
    $('upload').reset();
    $('studio').hidden = true;
    $('login').hidden = false;
    $('token').focus();
    status('Disconnected.');
  };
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
    element.alt = 'Selected photo preview';
    element.src = previewUrl;
    $('preview').append(element);
    status('');
  };
  const base64 = file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
  $('upload').onsubmit = async event => {
    event.preventDefault();
    const file = $('file').files[0], title = $('title').value.trim();
    if (!file || !title) { status('Choose a file and enter a caption.'); return; }
    const name = uploadId + '.' + types[file.type];
    const item = {file:name,title,category:$('theme').value,type:file.type.startsWith('video/') ? 'video' : 'photo'};
    const controls = [...$('upload').elements,$('disconnect')];
    controls.forEach(control => control.disabled = true);
    status('Uploading… Keep this page open.');
    try {
      const head = await api(repo + '/commits/main');
      const manifest = await api(repo + '/contents/gallery-media.json?ref=' + head.sha);
      const bytes = Uint8Array.from(atob(manifest.content), char => char.charCodeAt(0));
      const entries = JSON.parse(new TextDecoder().decode(bytes));
      if (!entries.some(entry => entry.file === name)) {
        const blob = await api(repo + '/git/blobs','POST',{encoding:'base64',content:await base64(file)});
        const tree = await api(repo + '/git/trees','POST',{base_tree:head.commit.tree.sha,tree:[
          {path:'media/' + name,mode:'100644',type:'blob',sha:blob.sha},
          {path:'gallery-media.json',mode:'100644',type:'blob',content:JSON.stringify([item,...entries],null,2)+'\n'}
        ]});
        const commit = await api(repo + '/git/commits','POST',{message:'Add gallery media: ' + title,tree:tree.sha,parents:[head.sha]});
        await api(repo + '/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
      }
      clearPreview();
      $('file').value = '';
      $('title').value = '';
      status('Saved. Your media will appear under ' + $('theme').selectedOptions[0].text + ' after the website deploys.');
    } catch (error) { status('Publish could not be confirmed. ' + error.message + ' You can retry with the same file.'); }
    finally { controls.forEach(control => control.disabled = false); }
  };
})();
