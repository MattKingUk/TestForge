/*
 * Returns the JavaScript source code to inject into browser pages
 * for recording user interactions and generating element selectors.
 */
export function getRecordingScript(): string {
  return `
(function() {
  if (window.__testforge_initialized) return;
  window.__testforge_initialized = true;

  var isRecording = false;
  var pendingInput = null;
  var pendingInputTimer = null;

  window.__testforge_setRecording = function(enabled) {
    isRecording = enabled;
    if (!enabled && pendingInput) {
      flushPendingInput();
    }
  };

  function getImplicitRole(el) {
    var tag = el.tagName;
    if (tag === 'A' && el.hasAttribute('href')) return 'link';
    if (tag === 'BUTTON') return 'button';
    if (tag === 'INPUT') {
      var typeMap = {
        checkbox: 'checkbox', radio: 'radio', text: 'textbox',
        email: 'textbox', password: 'textbox', search: 'searchbox',
        tel: 'textbox', url: 'textbox', number: 'spinbutton', range: 'slider'
      };
      return typeMap[el.type] || 'textbox';
    }
    if (tag === 'SELECT') return 'combobox';
    if (tag === 'TEXTAREA') return 'textbox';
    if (tag === 'IMG') return 'img';
    if (tag === 'NAV') return 'navigation';
    if (tag === 'MAIN') return 'main';
    return null;
  }

  function getCssSelector(el) {
    if (el.id && /^[a-zA-Z][\\\\w-]*$/.test(el.id)) return '#' + el.id;
    var parts = [];
    var current = el;
    while (current && current !== document.body && current !== document.documentElement) {
      var selector = current.tagName.toLowerCase();
      if (current.id && /^[a-zA-Z][\\\\w-]*$/.test(current.id)) {
        parts.unshift('#' + current.id);
        break;
      }
      if (current.className && typeof current.className === 'string') {
        var classes = current.className.trim().split(/\\\\s+/).filter(function(c) {
          return c.length > 0 && c.length < 50;
        });
        if (classes.length > 0) {
          selector += '.' + classes.slice(0, 2).join('.');
        }
      }
      var parent = current.parentElement;
      if (parent) {
        var siblings = Array.from(parent.children).filter(function(s) {
          return s.tagName === current.tagName;
        });
        if (siblings.length > 1) {
          var idx = siblings.indexOf(current) + 1;
          selector += ':nth-of-type(' + idx + ')';
        }
      }
      parts.unshift(selector);
      current = current.parentElement;
    }
    return parts.join(' > ');
  }

  function getXPath(el) {
    if (el.id) return '//*[@id="' + el.id + '"]';
    var parts = [];
    var current = el;
    while (current && current.nodeType === 1) {
      if (current === document.documentElement) { parts.unshift('html'); break; }
      var idx = 1;
      var sib = current.previousElementSibling;
      while (sib) {
        if (sib.tagName === current.tagName) idx++;
        sib = sib.previousElementSibling;
      }
      parts.unshift(current.tagName.toLowerCase() + '[' + idx + ']');
      current = current.parentElement;
    }
    return '/' + parts.join('/');
  }

  function generateSelectors(el) {
    var selectors = [];

    // 1. data-testid (highest priority)
    var testId = el.getAttribute('data-testid') || el.getAttribute('data-test-id') || el.getAttribute('data-cy');
    if (testId) {
      selectors.push({ strategy: 'testId', value: testId });
    }

    // 2. ARIA role + accessible name
    var role = el.getAttribute('role') || getImplicitRole(el);
    var name = el.getAttribute('aria-label');
    if (!name) {
      var labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        var labelEl = document.getElementById(labelledBy);
        if (labelEl) name = labelEl.textContent.trim();
      }
    }
    if (!name && (el.tagName === 'BUTTON' || el.tagName === 'A')) {
      name = el.textContent.trim().substring(0, 80);
    }
    if (!name && el.tagName === 'INPUT') {
      var lbl = el.closest('label') || (el.id ? document.querySelector('label[for="' + el.id + '"]') : null);
      if (lbl) name = lbl.textContent.trim().substring(0, 80);
    }
    if (role && name) {
      selectors.push({ strategy: 'role', value: JSON.stringify({ role: role, name: name }) });
    }

    // 3. Text content
    var text = el.textContent ? el.textContent.trim() : '';
    var textTags = ['A','BUTTON','SPAN','P','H1','H2','H3','H4','H5','H6','LABEL','LI','TD','TH'];
    if (text && text.length < 80 && textTags.indexOf(el.tagName) !== -1) {
      selectors.push({ strategy: 'text', value: text });
    }

    // 4. CSS selector
    selectors.push({ strategy: 'css', value: getCssSelector(el) });

    // 5. XPath (fallback)
    selectors.push({ strategy: 'xpath', value: getXPath(el) });

    return selectors;
  }

  function getFrameSelector() {
    if (window === window.top) return null;
    try {
      var frames = window.parent.document.querySelectorAll('iframe, frame');
      for (var i = 0; i < frames.length; i++) {
        if (frames[i].contentWindow === window) {
          return getCssSelector(frames[i]);
        }
      }
    } catch(e) { /* cross-origin frame */ }
    return null;
  }

  function getActionDescription(action, el, value) {
    var tag = el.tagName.toLowerCase();
    var text = el.textContent ? el.textContent.trim().substring(0, 40) : '';
    var label = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || '';
    switch(action) {
      case 'click':
        if (tag === 'button' || tag === 'a') return "Click '" + text + "'";
        if (tag === 'input') return "Click " + (el.type || 'input') + (label ? " '" + label + "'" : '');
        return "Click " + tag + (text ? " '" + text.substring(0,30) + "'" : '');
      case 'right-click':
        return "Right-click " + tag + (text ? " '" + text.substring(0,30) + "'" : '');
      case 'fill':
        return "Fill " + (label || tag) + " with '" + (value || '').substring(0,30) + "'";
      default:
        return action + ' on ' + tag;
    }
  }

  function flushPendingInput() {
    if (pendingInput) {
      window.__testforge_record(pendingInput);
      pendingInput = null;
    }
    if (pendingInputTimer) {
      clearTimeout(pendingInputTimer);
      pendingInputTimer = null;
    }
  }

  // Click handler
  document.addEventListener('click', function(e) {
    if (!isRecording) return;
    flushPendingInput();
    var target = e.target;
    if (!target || !(target instanceof Element)) return;
    // Don't record click on text inputs (fill event handles those)
    if ((target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && e.detail === 1) {
      if (target instanceof HTMLInputElement &&
          ['checkbox','radio','button','submit','reset','file'].indexOf(target.type) === -1) {
        return;
      }
    }
    window.__testforge_record({
      type: 'click',
      selectors: generateSelectors(target),
      coordinates: { x: Math.round(e.clientX), y: Math.round(e.clientY) },
      button: e.button === 2 ? 'right' : 'left',
      clickCount: e.detail || 1,
      description: getActionDescription(e.button === 2 ? 'right-click' : 'click', target),
      frameSelector: getFrameSelector(),
      timestamp: new Date().toISOString()
    });
  }, true);

  // Context menu (right-click)
  document.addEventListener('contextmenu', function(e) {
    if (!isRecording) return;
    var target = e.target;
    if (!target || !(target instanceof Element)) return;
    window.__testforge_record({
      type: 'click',
      selectors: generateSelectors(target),
      coordinates: { x: Math.round(e.clientX), y: Math.round(e.clientY) },
      button: 'right',
      clickCount: 1,
      description: getActionDescription('right-click', target),
      frameSelector: getFrameSelector(),
      timestamp: new Date().toISOString()
    });
  }, true);

  // Input handler (typing into text fields)
  document.addEventListener('input', function(e) {
    if (!isRecording) return;
    var target = e.target;
    if (!(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLTextAreaElement) &&
        !(target instanceof HTMLSelectElement)) return;
    var value = target.value;
    var selectors = generateSelectors(target);
    if (pendingInputTimer) clearTimeout(pendingInputTimer);
    pendingInput = {
      type: target instanceof HTMLSelectElement ? 'select' : 'fill',
      selectors: selectors,
      value: value,
      description: getActionDescription('fill', target, value),
      frameSelector: getFrameSelector(),
      timestamp: new Date().toISOString()
    };
    pendingInputTimer = setTimeout(function() {
      flushPendingInput();
    }, 500);
  }, true);

  // Change handler (select dropdowns, checkboxes, file inputs)
  document.addEventListener('change', function(e) {
    if (!isRecording) return;
    var target = e.target;
    if (target instanceof HTMLSelectElement) {
      flushPendingInput();
      window.__testforge_record({
        type: 'select',
        selectors: generateSelectors(target),
        value: target.value,
        selectedText: target.options[target.selectedIndex] ? target.options[target.selectedIndex].text : '',
        description: 'Select "' + (target.options[target.selectedIndex] ? target.options[target.selectedIndex].text : target.value) + '"',
        frameSelector: getFrameSelector(),
        timestamp: new Date().toISOString()
      });
    } else if (target instanceof HTMLInputElement && target.type === 'file') {
      var fileNames = Array.from(target.files || []).map(function(f) { return f.name; });
      window.__testforge_record({
        type: 'fileUpload',
        selectors: generateSelectors(target),
        filePaths: fileNames,
        description: 'Upload file(s): ' + fileNames.join(', '),
        frameSelector: getFrameSelector(),
        timestamp: new Date().toISOString()
      });
    }
  }, true);

  // Keydown handler (shortcuts, special keys)
  document.addEventListener('keydown', function(e) {
    if (!isRecording) return;
    var isModifier = e.ctrlKey || e.altKey || e.metaKey;
    var specialKeys = ['Enter','Tab','Escape','Backspace','Delete',
      'ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
      'Home','End','PageUp','PageDown',
      'F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12'];
    var isSpecialKey = specialKeys.indexOf(e.key) !== -1;
    if (!isModifier && !isSpecialKey) return;
    if (['Shift','Control','Alt','Meta'].indexOf(e.key) !== -1) return;
    flushPendingInput();
    var modifiers = [];
    if (e.ctrlKey) modifiers.push('Control');
    if (e.altKey) modifiers.push('Alt');
    if (e.shiftKey) modifiers.push('Shift');
    if (e.metaKey) modifiers.push('Meta');
    var keyCombo = modifiers.length > 0 ? modifiers.join('+') + '+' + e.key : e.key;
    window.__testforge_record({
      type: 'keypress',
      key: e.key,
      modifiers: modifiers,
      selectors: e.target instanceof Element ? generateSelectors(e.target) : [],
      description: 'Press ' + keyCombo,
      frameSelector: getFrameSelector(),
      timestamp: new Date().toISOString()
    });
  }, true);

  // Scroll handler (debounced)
  var scrollTimer = null;
  document.addEventListener('scroll', function(e) {
    if (!isRecording) return;
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function() {
      var target = e.target === document ? null : e.target;
      window.__testforge_record({
        type: 'scroll',
        selectors: target instanceof Element ? generateSelectors(target) : [],
        scrollX: Math.round(target instanceof Element ? target.scrollLeft : window.scrollX),
        scrollY: Math.round(target instanceof Element ? target.scrollTop : window.scrollY),
        description: 'Scroll to (' + Math.round(window.scrollX) + ', ' + Math.round(window.scrollY) + ')',
        frameSelector: getFrameSelector(),
        timestamp: new Date().toISOString()
      });
    }, 300);
  }, true);

  // Flush pending input before page unload
  window.addEventListener('beforeunload', function() {
    flushPendingInput();
  });
})();
`;
}
