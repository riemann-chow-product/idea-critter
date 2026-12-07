(function () {
  'use strict';

  const input = document.getElementById('quick-text');
  const saveButton = document.getElementById('quick-save');

  function parseTags(raw) {
    const tags = [];
    const title = raw.replace(/#([^\s#]+)/g, (_match, tag) => {
      tags.push(tag);
      return ' ';
    }).replace(/\s+/g, ' ').trim();
    return { title, tags };
  }

  function submit() {
    const { title, tags } = parseTags(input.value);
    if (!title) {
      input.focus();
      return;
    }
    window.IdeaBridge.captureIdea({ title, tags });
    input.value = '';
    window.IdeaBridge.hideQuick();
  }

  saveButton.addEventListener('click', submit);

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      input.value = '';
      window.IdeaBridge.hideQuick();
    }
  });

  window.IdeaBridge.onQuickFocus(() => {
    input.value = '';
    setTimeout(() => input.focus(), 20);
  });

  setTimeout(() => input.focus(), 30);
})();
