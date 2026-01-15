
(function () {
    // --- Configuration ---
    const CONFIG = {
        API_BASE: '.', // Local PHP files
        REDIRECT_UR: 'https://mbmsonlyflixv1.vercel.app/',
        PRICES: {
            'btn-comprar1190': 1190,
            'btn-comprar1990': 1990
        }
    };

    let state = {
        email: '',
        price: 0,
        txId: null,
        pixCode: '',
        timerInterval: null,
        pollInterval: null
    };

    // --- DOM Elements ---
    let modal, step1, step2, step3, emailInput, qrImg, pixCodeInput, timerDisplay;

    // --- Initialization ---
    function init() {
        injectModalStyles();
        createModalHTML();
        setupGlobalClickDelegation(); // ROBUST CLICK HANDLING
        attachVisualObservers();      // Text updates only
        attachVideoOverlayLogic();    // Preview Videos (Overlay + Optimization)
        attachHeroBehavior();         // Hero VSL
        console.log('OnlyFlix Payment Module Initialized');
    }

    // --- CLICK DELEGATION (Fix for Mobile/React Issues) ---
    function setupGlobalClickDelegation() {
        // Use CAPTURE phase to intercept clicks before React or other listeners stop them
        document.body.addEventListener('click', (e) => {
            // Find closest purchase button
            const btn1190 = e.target.closest('.btn-comprar1190');
            const btn1990 = e.target.closest('.btn-comprar1990');

            if (btn1190) {
                e.preventDefault();
                e.stopPropagation();
                console.log('Global Delegate: Opening Modal 11.90');
                openModal(1190);
                return;
            }

            if (btn1990) {
                e.preventDefault();
                e.stopPropagation();
                console.log('Global Delegate: Opening Modal 19.90');
                openModal(1990);
                return;
            }
        }, { capture: true }); // Capture is key!
    }

    // --- VISUAL TEXT UPDATES (Selection Plan Text) ---
    function attachVisualObservers() {
        const updateButtonText = () => {
            const buttons = document.querySelectorAll('.btn-comprar1190, .btn-comprar1990');
            buttons.forEach(btn => {
                if (btn.hasAttribute('data-visual-processed')) return;

                // Ensure cursor pointer
                btn.style.cursor = 'pointer';

                // Update Text if inside Pricing
                if (btn.closest('#pricing')) {
                    if (btn.innerText.toUpperCase().includes('ASSINAR AGORA')) {
                        const innerBtn = btn.querySelector('button');
                        if (innerBtn) innerBtn.innerText = 'SELECIONAR PLANO';
                        else btn.innerText = 'SELECIONAR PLANO';
                    }
                }

                btn.setAttribute('data-visual-processed', 'true');
            });
        };

        const observer = new MutationObserver((mutations) => {
            updateButtonText();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        updateButtonText(); // Initial run
    }


    // --- HERO VSL BEHAVIOR ---
    function attachHeroBehavior() {
        const runHeroBinding = () => {
            const heroSection = document.querySelector('main > section:first-child');
            if (!heroSection) return;
            const container = heroSection.querySelector('.aspect-video');
            if (!container) return;

            // 1. Inject Visual Play Icon
            if (!container.querySelector('.mf-play-icon')) {
                const icon = document.createElement('div');
                icon.className = 'mf-play-icon';
                icon.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>`;
                container.appendChild(icon);
            }

            // 2. Bind Listeners to the MAIN video
            const mainVideo = container.querySelector('video[controls]');
            if (mainVideo && !mainVideo.hasAttribute('data-hero-bound')) {
                mainVideo.addEventListener('play', () => {
                    const icon = container.querySelector('.mf-play-icon');
                    if (icon) icon.classList.add('hidden');
                });
                mainVideo.addEventListener('pause', () => {
                    const icon = container.querySelector('.mf-play-icon');
                    if (icon) icon.classList.remove('hidden');
                });
                mainVideo.setAttribute('data-hero-bound', 'true');
            }
        };

        const observer = new MutationObserver((mutations) => runHeroBinding());
        observer.observe(document.body, { childList: true, subtree: true });
        runHeroBinding();
    }


    // --- PREVIEW VIDEOS BEHAVIOR (Overlay + Optimization) ---
    function attachVideoOverlayLogic() {
        const runVideoBinding = () => {
            const premiumSection = document.getElementById('premium-creators');
            if (!premiumSection) return;

            const videos = premiumSection.querySelectorAll('video');

            videos.forEach(video => {
                // OPTIMIZATION: Force preload="none" to save mobile bandwidth
                if (!video.hasAttribute('data-optimized')) {
                    video.preload = 'none';
                    video.setAttribute('data-optimized', 'true');
                }

                if (video.hasAttribute('data-overlay-bound')) return;

                video.addEventListener('ended', handleVideoEnded);
                video.addEventListener('play', handleVideoPlay);
                video.addEventListener('pause', handleVideoPause);
                video.setAttribute('data-overlay-bound', 'true');

                createPlayIcon(video);
            });
        };

        const createPlayIcon = (video) => {
            const parent = video.parentElement;
            if (parent.querySelector('.mf-play-icon')) return;
            const icon = document.createElement('div');
            icon.className = 'mf-play-icon';
            icon.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>`;
            parent.appendChild(icon);
        };

        const handleVideoPlay = (e) => {
            const video = e.target;
            const parent = video.parentElement;
            const icon = parent.querySelector('.mf-play-icon');
            if (icon) icon.classList.add('hidden');
        };

        const handleVideoPause = (e) => {
            const video = e.target;
            const parent = video.parentElement;
            if (video.ended) return;
            const icon = parent.querySelector('.mf-play-icon');
            if (icon) icon.classList.remove('hidden');
        };

        const handleVideoEnded = (e) => {
            const video = e.target;
            const parent = video.parentElement;
            const icon = parent.querySelector('.mf-play-icon');
            if (icon) icon.style.display = 'none';

            if (parent.querySelector('.mf-video-overlay')) return;

            const overlay = document.createElement('div');
            overlay.className = 'mf-video-overlay';
            overlay.innerHTML = `
                <h3>Assine para Ver Completo</h3>
                <p>Continue assistindo conteúdos exclusivos assinando nosso Premium.</p>
                <button class="mf-overlay-btn">VER PLANOS</button>
            `;

            const btn = overlay.querySelector('button');
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                const pricing = document.getElementById('pricing');
                if (pricing) pricing.scrollIntoView({ behavior: 'smooth' });
            });
            overlay.addEventListener('click', (ev) => ev.stopPropagation());
            parent.appendChild(overlay);
        };

        const observer = new MutationObserver((mutations) => runVideoBinding());
        observer.observe(document.body, { childList: true, subtree: true });
        runVideoBinding();
    }

    function injectModalStyles() { }

    function createModalHTML() {
        const modalHTML = `
            <div id="mf-payment-modal">
                <div class="mf-modal-content">
                    <span class="mf-close">&times;</span>
                    
                    <!-- Step 1: Email -->
                    <div id="mf-step-1" class="mf-step active">
                        <h2 class="mf-title">Quase lá!</h2>
                        <p class="mf-subtitle">Informe seu melhor e-mail para liberar seu acesso.</p>
                        <input type="email" id="mf-email-input" class="mf-input" placeholder="Seu melhor e-mail" required>
                        <button id="mf-submit-email" class="mf-btn mf-btn-primary">CONTINUAR</button>
                    </div>

                    <!-- Step 2: Loading -->
                    <div id="mf-step-2" class="mf-step">
                        <h2 class="mf-title">Gerando PIX...</h2>
                        <div class="mf-loader"></div>
                        <p class="mf-subtitle">Aguarde enquanto preparamos seu pagamento seguro.</p>
                    </div>

                    <!-- Step 3: QR Code -->
                    <div id="mf-step-3" class="mf-step">
                        <h2 class="mf-title">Finalize seu Pagamento</h2>
                        <p class="mf-subtitle" style="margin-bottom: 10px;">Após o pagamento confirmado, você será redirecionado ao nosso site com todo o conteúdo Premium.</p>
                        
                        <div id="mf-plan-info" class="mf-plan-info">
                            <!-- Inserido via JS -->
                        </div>

                        <div class="mf-timer" id="mf-timer" style="margin-top: 10px;">15:00</div>
                        
                        <div class="mf-qr-container">
                            <img id="mf-qr-img" class="mf-qr-img" src="" alt="QR Code Pix">
                        </div>
                        
                        <div class="mf-copy-paste-container">
                            <input type="text" id="mf-pix-code-input" class="mf-copy-input" readonly>
                        </div>
                        
                        <button id="mf-copy-btn" class="mf-btn mf-btn-outline" style="margin-bottom: 10px;">COPIAR CÓDIGO PIX</button>
                        <button id="mf-check-btn" class="mf-btn mf-btn-primary">JÁ PAGUEI, VERIFICAR</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Bind Elements
        modal = document.getElementById('mf-payment-modal');
        step1 = document.getElementById('mf-step-1');
        step2 = document.getElementById('mf-step-2');
        step3 = document.getElementById('mf-step-3');
        emailInput = document.getElementById('mf-email-input');
        qrImg = document.getElementById('mf-qr-img');
        pixCodeInput = document.getElementById('mf-pix-code-input');
        timerDisplay = document.getElementById('mf-timer');

        // Close Listeners
        document.querySelector('.mf-close').addEventListener('click', closeModal);
        window.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

        // Step 1 Listener
        document.getElementById('mf-submit-email').addEventListener('click', handleEmailSubmit);

        // Step 3 Listeners
        document.getElementById('mf-copy-btn').addEventListener('click', copyPixCode);
        document.getElementById('mf-check-btn').addEventListener('click', manualCheckStatus);
    }

    function openModal(price) {
        state.price = price;
        state.email = '';
        emailInput.value = '';

        const isLifetime = price === 1990;
        const planName = isLifetime ? "ACESSO VITALÍCIO" : "PLANO 30 DIAS";
        const planPrice = isLifetime ? "R$ 19,90" : "R$ 11,90";

        const planInfoEl = document.getElementById('mf-plan-info');
        if (planInfoEl) {
            planInfoEl.innerHTML = `
                <span class="mf-plan-name">${planName}</span>
                <span class="mf-plan-price">${planPrice}</span>
            `;
        }

        step1.classList.add('active');
        step2.classList.remove('active');
        step3.classList.remove('active');

        modal.classList.add('active');

        // Ensure modal is visibly top
        modal.style.display = 'flex';
    }

    function closeModal() {
        modal.classList.remove('active');
        modal.style.display = 'none'; // Explicit
        stopTimer();
        stopPolling();
    }

    async function handleEmailSubmit() {
        const email = emailInput.value;
        if (!email || !email.includes('@')) {
            alert('Por favor, insira um e-mail válido.');
            return;
        }
        state.email = email;

        step1.classList.remove('active');
        step2.classList.add('active');

        try {
            const webhookBaseUrl = "https://onlyflix.sitoficial.shop/webhook.php";
            const payload = {
                amount: state.price,
                email: state.email,
                webhook_url: `${webhookBaseUrl}?email=${encodeURIComponent(state.email)}`
            };

            const response = await fetch('/create_pix', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const responseText = await response.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch (e) {
                console.error('Non-JSON response:', responseText);
                throw new Error('Erro na comunicação com o servidor. Resposta inválida.');
            }

            if (!response.ok) {
                throw new Error(data.message || 'Erro ao gerar Pix');
            }

            const root = data.data || data;
            const txId = root.id;
            let pixCode = root.qr_code_text || root.emv || root.payload || root.pix_code;

            if (!pixCode && root.qr_code && typeof root.qr_code === 'string' && root.qr_code.startsWith('000201')) {
                pixCode = root.qr_code;
            }

            let qrImage = root.qr_code_base64 || root.qr_code_url || root.qrcode_url;
            if (!qrImage && pixCode) {
                qrImage = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(pixCode)}`;
            }

            if (pixCode && txId) {
                state.txId = txId;
                renderPix(qrImage, pixCode);
                startPolling(txId);
            } else {
                alert('Erro: Não foi possível obter o código Pix.');
                step2.classList.remove('active');
                step1.classList.add('active');
            }
        } catch (error) {
            console.error('Payment Error:', error);
            alert(`Erro ao criar Pix: ${error.message}`);
            step2.classList.remove('active');
            step1.classList.add('active');
        }
    }

    function renderPix(qrImage, pixCode) {
        state.pixCode = pixCode;
        qrImg.src = qrImage;
        pixCodeInput.value = pixCode;
        step2.classList.remove('active');
        step3.classList.add('active');
        startTimer(15 * 60);
    }

    function copyPixCode() {
        navigator.clipboard.writeText(state.pixCode).then(() => {
            const btn = document.getElementById('mf-copy-btn');
            const originalText = btn.innerText;
            btn.innerText = 'COPIADO!';
            setTimeout(() => btn.innerText = originalText, 2000);
        });
    }

    function startTimer(duration) {
        stopTimer();
        let timer = duration, minutes, seconds;
        state.timerInterval = setInterval(function () {
            minutes = parseInt(timer / 60, 10);
            seconds = parseInt(timer % 60, 10);
            minutes = minutes < 10 ? "0" + minutes : minutes;
            seconds = seconds < 10 ? "0" + seconds : seconds;
            timerDisplay.textContent = minutes + ":" + seconds;
            if (--timer < 0) {
                stopTimer();
                timerDisplay.textContent = "EXPIRADO";
                alert("O tempo para pagamento expirou. Gere um novo Pix.");
                closeModal();
            }
        }, 1000);
    }

    function stopTimer() {
        if (state.timerInterval) clearInterval(state.timerInterval);
    }

    function startPolling(txId) {
        stopPolling();
        state.pollInterval = setInterval(async () => {
            await checkStatus(txId);
        }, 5000);
    }

    function stopPolling() {
        if (state.pollInterval) clearInterval(state.pollInterval);
    }

    async function checkStatus(txId) {
        const url = `/check_status?id=${txId}`;
        try {
            const response = await fetch(url);
            if (!response.ok) return;
            const data = await response.json();
            if (data) {
                let status = '';
                if (data.status) status = data.status.toString().toUpperCase();
                if (data.paid) status = 'PAID';
                if (['PAID', 'APPROVED', 'CONCLUIDA', 'COMPLETED', 'SUCCEEDED'].includes(status)) {
                    stopPolling();
                    const btn = document.getElementById('mf-check-btn');
                    if (btn) btn.innerText = 'PAGAMENTO APROVADO!';
                    setTimeout(() => { window.location.href = CONFIG.REDIRECT_UR; }, 1000);
                }
            }
        } catch (e) {
            console.error(e);
        }
    }

    function manualCheckStatus() {
        if (state.txId) {
            checkStatus(state.txId);
            const btn = document.getElementById('mf-check-btn');
            const original = btn.innerText;
            btn.innerText = 'VERIFICANDO...';
            setTimeout(() => btn.innerText = original, 2000);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
