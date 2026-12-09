(function () {
      if (!document.documentElement.dataset.theme && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        document.documentElement.dataset.theme = 'light';
      }
    })();
