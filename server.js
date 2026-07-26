const express = require('express');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const AdblockerPlugin = require('puppeteer-extra-plugin-adblocker');

puppeteer.use(StealthPlugin());
puppeteer.use(AdblockerPlugin({ blockTrackers: true }));

const app = express();
const PORT = process.env.PORT || 3000;

app.get('/api/get-video', async (req, res) => {
    const animeUrl = req.query.url;
    
    if (!animeUrl) {
        return res.status(400).json({ success: false, error: 'URL is required' });
    }

    let browser;
    try {
        browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });

        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        // جمع روابط الجودات الحقيقية أثناء اعتراض الطلبات أو استخراجها من الصفحة
        let resolutions = {};

        page.on('response', async (response) => {
            const url = response.url();
            // هنا يمكنك التقاط روابط الفيديوهات المباشرة أو ملقحات السيرفر بناءً على الموقع الذي تستهدفه
            if (url.includes('.mp4') || url.includes('.m3u8')) {
                if (url.includes('1080')) resolutions['1080p'] = url;
                else if (url.includes('720')) resolutions['720p'] = url;
                else if (url.includes('480')) resolutions['480p'] = url;
                else if (!resolutions['Default']) resolutions['Default'] = url;
            }
        });

        await page.goto(animeUrl, { waitUntil: 'networkidle2', timeout: 30000 });

        // محاولة استخراج روابط الجودات مباشرة من عناصر الصفحة إذا كانت متاحة (أزرار الجودة مثلاً)
        const extractedLinks = await page.evaluate(() => {
            let links = {};
            // مثال افتراضي للبحث عن عناصر الجودة في صفحة العرض
            const qualityElements = document.querySelectorAll('.quality-select, video source, iframe');
            qualityElements.forEach(el => {
                let src = el.src || el.getAttribute('data-url');
                let qual = el.innerText || el.getAttribute('data-quality');
                if (src && qual) {
                    links[qual.trim()] = src.trim();
                }
            });
            return links;
        });

        resolutions = { ...resolutions, ...extractedLinks };

        await browser.close();

        // إذا لم يتم العثور على خريطة جودات، نبعث على الأقل رابط افتراضي واحد
        if (Object.keys(resolutions).length === 0) {
            return res.json({ success: false, error: 'Could not extract video links' });
        }

        res.json({
            success: true,
            resolutions: resolutions,
            url: Object.values(resolutions)[0] // رابط احتياطي أول
        });

    } catch (error) {
        if (browser) await browser.close();
        res.status(500).json({ success: false, error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Anime Scraper API running on port ${PORT}`);
});