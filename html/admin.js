(function () {
  var loginForm = document.getElementById('admin-login');
  var loginStatus = document.getElementById('login-status');
  var dashboard = document.getElementById('admin-dashboard');
  var list = document.getElementById('admin-service-list');
  var listStatus = document.getElementById('activity-list-status');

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

  function showLogin() {
    loginForm.hidden = false;
    dashboard.hidden = true;
  }

  function showDashboard() {
    loginForm.hidden = true;
    dashboard.hidden = false;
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

  function appendField(form, name, labelNe, labelEn, value, multiline) {
    var group = document.createElement('div');
    group.className = 'form-group';
    var id = 'service-' + form.dataset.serviceId + '-' + name;
    var label = document.createElement('label');
    label.htmlFor = id;
    appendLocalized(label, labelNe, labelEn);

    var input = document.createElement(multiline ? 'textarea' : 'input');
    input.id = id;
    input.name = name;
    input.value = value || '';
    if (!multiline) {
      input.type = 'text';
      input.maxLength = name.indexOf('Description') === 0 ? 10000 : 200;
    } else {
      input.rows = 4;
      input.maxLength = 10000;
    }
    group.append(label, input);
    form.querySelector('.admin-fields').appendChild(group);
  }

  function createServiceForm(service) {
    var form = document.createElement('form');
    form.className = 'card admin-service-form';
    form.dataset.serviceId = String(service.Serviceid);

    var heading = document.createElement('h3');
    appendLocalized(
      heading,
      'गतिविधि #' + service.Serviceid,
      'Activity #' + service.Serviceid
    );
    form.appendChild(heading);

    var fields = document.createElement('div');
    fields.className = 'admin-fields';
    form.appendChild(fields);
    appendField(form, 'Name', 'नाम (अंग्रेजी)', 'Name (English)', service.Name, false);
    appendField(form, 'Name_np', 'नाम (नेपाली)', 'Name (Nepali)', service.Name_np, false);
    appendField(form, 'Description', 'विवरण (अंग्रेजी)', 'Description (English)', service.Description, true);
    appendField(form, 'Description_np', 'विवरण (नेपाली)', 'Description (Nepali)', service.Description_np, true);
    appendField(form, 'Icon', 'आइकन', 'Icon', service.Icon, false);

    var activeGroup = document.createElement('div');
    activeGroup.className = 'admin-checkbox';
    var activeLabel = document.createElement('label');
    activeLabel.htmlFor = 'service-' + service.Serviceid + '-Active';
    appendLocalized(activeLabel, 'सक्रिय', 'Active');
    var activeInput = document.createElement('input');
    activeInput.id = activeLabel.htmlFor;
    activeInput.name = 'Active';
    activeInput.type = 'checkbox';
    activeInput.checked = service.Active === true || service.Active === 1;
    activeGroup.append(activeInput, activeLabel);
    form.appendChild(activeGroup);

    var message = document.createElement('p');
    message.className = 'admin-status admin-form-status';
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    message.hidden = true;
    form.appendChild(message);

    var save = document.createElement('button');
    save.className = 'btn btn-primary';
    save.type = 'submit';
    appendLocalized(save, 'परिवर्तन सुरक्षित गर्नुहोस्', 'Save Changes');
    form.appendChild(save);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      save.disabled = true;
      setStatus(message, 'सुरक्षित गर्दै...', 'Saving...', 'is-pending');

      var data = new FormData(form);
      var payload = {
        Serviceid: Number(form.dataset.serviceId),
        Name: data.get('Name'),
        Name_np: data.get('Name_np'),
        Description: data.get('Description'),
        Description_np: data.get('Description_np'),
        Icon: data.get('Icon'),
        Active: activeInput.checked
      };

      try {
        var response = await fetch('/api/admin/services', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (response.status === 401) {
          showLogin();
          setStatus(loginStatus, 'सत्र सकियो। पुनः लगइन गर्नुहोस्।', 'Your session expired. Please sign in again.', 'is-error');
          return;
        }
        if (!response.ok) {
          throw new Error('Update request failed with status ' + response.status);
        }
        setStatus(message, 'परिवर्तन सुरक्षित भयो।', 'Changes saved.', 'is-success');
      } catch (error) {
        console.error('Could not update farm activity.', error);
        setStatus(message, 'परिवर्तन सुरक्षित गर्न सकिएन।', 'Could not save changes.', 'is-error');
      } finally {
        save.disabled = false;
      }
    });

    return form;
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
        showLogin();
        setStatus(loginStatus, 'सत्र सकियो। पुनः लगइन गर्नुहोस्।', 'Your session expired. Please sign in again.', 'is-error');
        return;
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
        return;
      }
      var forms = document.createDocumentFragment();
      data.services.forEach(function (service) {
        forms.appendChild(createServiceForm(service));
      });
      list.replaceChildren(forms);
    } catch (error) {
      console.error('Could not load activities for the admin panel.', error);
      setStatus(listStatus, 'गतिविधिहरू लोड गर्न सकिएन।', 'Could not load activities.', 'is-error');
    }
  }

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
