// Inicialização do painel (roda depois do Decap CMS carregar).
// O endereço do login é o do próprio site, então o painel funciona no domínio final
// e nas prévias do Cloudflare sem editar o config.yml. O resto vem de admin/config.yml.
CMS.init({
    config: {
        backend: { base_url: window.location.origin },
        site_url: window.location.origin,
        display_url: window.location.origin,
    },
});
