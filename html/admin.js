(function () {
  var loginForm = document.getElementById('admin-login');
  var loginStatus = document.getElementById('login-status');
  var dashboard = document.getElementById('admin-dashboard');
  var addButton = document.getElementById('add-service');
  var list = document.getElementById('admin-service-list');
  var listStatus = document.getElementById('activity-list-status');
  var editorDialog = document.getElementById('service-editor-dialog');
  var editor = document.getElementById('service-editor');
  var editorHeading = document.getElementById('editor-heading');
  var editorStatus = document.getElementById('editor-status');

  function setStatus(element, ne, en, type) {
    var nepali = document.createElement('span');
    nepali.className = 'l-ne';
    nepali.textContent = ne;
    var english = document.createElement('span');
    english.className = 'l-en';
    english.textContent = en;
    element.replaceChildren(nepali, english);
    element.className = 'admin-status' + (type ? ' ' + type : '');
    element.hidden = false;
  }

  function appendLocalized(parent, ne, en) {
    var nepali = document.createElement('span');
    nepali.className = 'l-ne';
    nepali.textContent = ne;
    var english = document.createElement('span');
    english.className = 'l-en';
    english.textContent = en;
    parent.append(nepali, english);
  }

  function showLogin() {
    loginForm.hidden = false;
    dashboard.hidden = true;
  }

  function showDashboard() {
    loginForm.hidden = true;
    dashboard.hidden = false;
  }

  function openEditor(mode, service) {
    editor.reset();
    editor.dataset.mode = mode;
    editorHeading.replaceChildren();
    if (service) {
      editor.dataset.rowid = String(service.rowid);
      editor.elements.namedItem('Name').value = service.Name || '';
      editor.elements.namedItem('Name_np').value = service.Name_np || '';
      editor.elements.namedItem('Description').value = service.Description || '';
      editor.elements.namedItem('Description_np').value = service.Description_np || '';
      editor.elements.namedItem('Icon').value = service.Icon || '';
      editor.elements.namedItem('Active').checked = service.Active === true || service.Active === 1;
      appendLocalized(
        editorHeading,
        service.Name_np || service.Name || 'गतिविधि',
        service.Name || service.Name_np || 'Activity'
      );
    } else {
      delete editor.dataset.rowid;
      editor.elements.namedItem('Active').checked = true;
      appendLocalized(editorHeading, 'नयाँ गतिविधि', 'New Activity');
    }
    editorStatus.hidden = true;
    editorDialog.showModal();
  }

  function createTableCell(ne, en, className) {
    var cell = document.createElement('td');
    if (className) {
      cell.className = className;
    }
    appendLocalized(cell, ne, en);
    return cell;
  }

  function createServiceRow(service) {
    var row = document.createElement('tr');
    row.dataset.rowid = String(service.rowid);

    var iconCell = document.createElement('td');
    var icon = document.createElement('span');
    icon.className = 'admin-table-icon';
    icon.textContent = service.Icon || '';
    iconCell.appendChild(icon);
    row.appendChild(iconCell);

    var nameCell = document.createElement('td');
    var name = document.createElement('div');
    name.className = 'admin-service-name';
    var nepaliName = document.createElement('span');
    nepaliName.className = 'l-ne';
    nepaliName.textContent = service.Name_np || service.Name || '';
    var englishName = document.createElement('span');
    englishName.className = 'l-en';
    englishName.textContent = service.Name || service.Name_np || '';
    name.append(nepaliName, englishName);
    nameCell.appendChild(name);
    row.appendChild(nameCell);

    var active = service.Active === true || service.Active === 1;
    var activeCell = createTableCell(
      active ? 'सक्रिय' : 'निष्क्रिय',
      active ? 'Active' : 'Inactive',
      'admin-active-status' + (active ? ' is-active' : '')
    );
    row.appendChild(activeCell);

    var actionsCell = document.createElement('td');
    var actions = document.createElement('div');
    actions.className = 'admin-row-actions';

    var editButton = document.createElement('button');
    editButton.className = 'btn btn-outline-dark';
    editButton.type = 'button';
    appendLocalized(editButton, 'सम्पादन', 'Edit');
    editButton.addEventListener('click', function () {
      openEditor('edit', service);
    });

    var deleteButton = document.createElement('button');
    deleteButton.className = 'btn btn-danger';
    deleteButton.type = 'button';
    appendLocalized(deleteButton, 'मेटाउनुहोस्', 'Delete');
    deleteButton.addEventListener('click', function () {
      deleteService(service.rowid);
    });

    actions.append(editButton, deleteButton);
    actionsCell.appendChild(actions);
    row.appendChild(actionsCell);
    return row;
  }

  function handleUnauthorized() {
    if (editorDialog.open) {
      editorDialog.close();
    }
    showLogin();
    setStatus(loginStatus, 'सत्र सकियो। पुनः लगइन गर्नुहोस्।', 'Your session expired. Please sign in again.', 'is-error');
  }

  async function loadServices() {
    list.replaceChildren();
    setStatus(listStatus, 'गतिविधिहरू लोड हुँदैछन्...', 'Loading activities...', 'is-pending');
    try {
      var response = await fetch('/api/admin/services', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (response.status === 401) {
        handleUnauthorized();
        return false;
      }
      if (!response.ok) {
        throw new Error('Activity request failed with status ' + response.status);
      }

      var data = await response.json();
      if (!data || !Array.isArray(data.services)) {
        throw new Error('Activity response did not contain a services list.');
      }

      listStatus.hidden = true;

      if (data.services.length === 0) {
        setStatus(listStatus, 'कुनै गतिविधि भेटिएन।', 'No activities were found.', '');
        return true;
      }

      var rows = document.createDocumentFragment();
      data.services.forEach(function (service) {
        rows.appendChild(createServiceRow(service));
      });
      list.replaceChildren(rows);
      return true;
    } catch (error) {
      console.error('Could not load activities for the admin panel.', error);
      setStatus(listStatus, 'गतिविधिहरू लोड गर्न सकिएन।', 'Could not load activities.', 'is-error');
      return false;
    }
  }

  async function deleteService(rowid) {
    if (!window.confirm(window.L('यो गतिविधि मेटाउन निश्चित हुनुहुन्छ?', 'Delete this activity?'))) {
      return;
    }

    try {
      var response = await fetch('/api/admin/services', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rowid: rowid })
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!response.ok) {
        throw new Error('Delete request failed with status ' + response.status);
      }
      if (await loadServices()) {
        setStatus(listStatus, 'गतिविधि मेटाइयो।', 'Activity deleted.', 'is-success');
      }
    } catch (error) {
      console.error('Could not delete farm activity.', error);
      setStatus(listStatus, 'गतिविधि मेटाउन सकिएन।', 'Could not delete activity.', 'is-error');
    }
  }

  addButton.addEventListener('click', function () {
    openEditor('create');
  });

  function closeEditor() {
    editorDialog.close();
    editor.reset();
  }

  document.getElementById('close-editor').addEventListener('click', closeEditor);
  document.getElementById('cancel-editor').addEventListener('click', closeEditor);

  editor.addEventListener('submit', async function (event) {
    event.preventDefault();
    var saveButton = editor.querySelector('button[type="submit"]');
    var data = new FormData(editor);
    var payload = {
      Name: data.get('Name'),
      Name_np: data.get('Name_np'),
      Description: data.get('Description'),
      Description_np: data.get('Description_np'),
      Icon: data.get('Icon'),
      Active: editor.elements.namedItem('Active').checked
    };
    var mode = editor.dataset.mode;
    if (mode === 'edit') {
      payload.rowid = Number(editor.dataset.rowid);
    }

    saveButton.disabled = true;
    setStatus(editorStatus, 'सुरक्षित गर्दै...', 'Saving...', 'is-pending');
    try {
      var response = await fetch('/api/admin/services', {
        method: mode === 'edit' ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!response.ok) {
        throw new Error('Save request failed with status ' + response.status);
      }
      editorDialog.close();
      editor.reset();
      if (await loadServices()) {
        setStatus(
          listStatus,
          mode === 'edit' ? 'परिवर्तन सुरक्षित भयो।' : 'नयाँ गतिविधि थपियो।',
          mode === 'edit' ? 'Changes saved.' : 'Activity added.',
          'is-success'
        );
      }
    } catch (error) {
      console.error('Could not save farm activity.', error);
      setStatus(editorStatus, 'परिवर्तन सुरक्षित गर्न सकिएन।', 'Could not save activity.', 'is-error');
    } finally {
      saveButton.disabled = false;
    }
  });

  loginForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    var button = loginForm.querySelector('button[type="submit"]');
    var password = loginForm.elements.namedItem('password');
    button.disabled = true;
    setStatus(loginStatus, 'लगइन गर्दै...', 'Signing in...', 'is-pending');
    try {
      var response = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.value })
      });
      if (response.status === 401) {
        throw new Error('Invalid password.');
      }
      if (response.status === 503) {
        throw new Error('Admin password is not configured.');
      }
      if (!response.ok) {
        throw new Error('Login failed with status ' + response.status);
      }
      password.value = '';
      showDashboard();
      await loadServices();
    } catch (error) {
      console.error('Admin sign-in failed.', error);
      if (error.message === 'Invalid password.') {
        setStatus(loginStatus, 'पासवर्ड मिलेन।', 'The password is incorrect.', 'is-error');
      } else {
        setStatus(loginStatus, 'लगइन गर्न सकिएन। Worker secrets जाँच गर्नुहोस्।', 'Could not sign in. Check Worker secrets.', 'is-error');
      }
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('admin-logout').addEventListener('click', async function () {
    try {
      var response = await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
      if (!response.ok) {
        throw new Error('Logout failed with status ' + response.status);
      }
      list.replaceChildren();
      showLogin();
      setStatus(loginStatus, 'तपाईं लगआउट हुनुभयो।', 'You are signed out.', 'is-success');
    } catch (error) {
      console.error('Admin sign-out failed.', error);
      setStatus(listStatus, 'लगआउट गर्न सकिएन।', 'Could not sign out.', 'is-error');
    }
  });

  fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (response) {
      if (response.status === 401) {
        showLogin();
        return;
      }
      if (!response.ok) {
        throw new Error('Session check failed with status ' + response.status);
      }
      showDashboard();
      return loadServices();
    })
    .catch(function (error) {
      console.error('Could not check the admin session.', error);
      showLogin();
      setStatus(loginStatus, 'प्रशासक लगइन जाँच गर्न सकिएन।', 'Could not verify admin login.', 'is-error');
    });
})();
