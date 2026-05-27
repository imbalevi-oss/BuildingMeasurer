// estimate-parser.js - Универсальный парсер смет КС-2
// Расположение: /estimate-parser.js

const XLSX = require('xlsx');

// ==================== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ====================

function parseNumber(value) {
    if (value === null || value === undefined || value === '') return 0;
    if (typeof value === 'number') return value;
    let str = String(value).trim();
    if (str === '') return 0;
    str = str.replace(/\s/g, '').replace(',', '.');
    const match = str.match(/-?\d+(?:\.\d+)?/);
    if (match) {
        const num = parseFloat(match[0]);
        return isNaN(num) ? 0 : num;
    }
    return 0;
}

function parseNumberWithComma(value) {
    if (value === null || value === undefined || value === '') return null;
    let str = String(value).trim();
    if (str === '') return null;
    str = str.replace(/\s/g, '');
    str = str.replace(/^[*хx≈~=<>+\\/|:;]+/, '');
    if (str === '') return null;
    
    let result;
    if (str.includes(',') && !str.includes('.')) {
        result = str.replace(',', '.');
    } else if (str.includes(',') && str.includes('.')) {
        const lastComma = str.lastIndexOf(',');
        const lastDot = str.lastIndexOf('.');
        if (lastComma > lastDot) {
            result = str.replace(/\./g, '').replace(',', '.');
        } else {
            result = str.replace(/,/g, '');
        }
    } else {
        result = str;
    }
    
    const cleaned = result.replace(/[^\d.\-]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
}

function extractUnit(str) {
    if (!str) return 'шт';
    const strClean = String(str).trim();
    
    // Стандартные единицы измерения
    const units = {
        'шт': 'шт', 'штук': 'шт', 'штука': 'шт',
        'м³': 'м³', 'м3': 'м³', 'куб.м': 'м³', 'куб м': 'м³',
        'м²': 'м²', 'м2': 'м²', 'кв.м': 'м²', 'кв м': 'м²',
        'м': 'м', 'метр': 'м', 'пог.м': 'м', 'пог м': 'м',
        'т': 'т', 'тонна': 'т', 'тонн': 'т',
        'кг': 'кг', 'килограмм': 'кг',
        'л': 'л', 'литр': 'л',
        'компл': 'компл', 'комплект': 'компл',
        'набор': 'набор', 'наб': 'набор'
    };
    
    const lower = strClean.toLowerCase();
    for (const [key, value] of Object.entries(units)) {
        if (lower === key || lower.includes(key)) {
            return value;
        }
    }
    
    // Если подходит под паттерн единицы измерения
    if (/^[а-яА-ЯёЁa-zA-Z][а-яА-ЯёЁa-zA-Z\/\.²³]*$/.test(strClean)) {
        return strClean.replace('2', '²').replace('3', '³');
    }
    
    return 'шт';
}

function extractCodeFromString(str) {
    if (!str || typeof str !== 'string') return { code: null, comment: '' };
    const trimmed = str.trim();
    if (trimmed === '') return { code: null, comment: '' };
    
    // Паттерны для поиска кода (от более специфичных к общим)
    const patterns = [
        // 1.49-9201-1-3/1
        /^(\d+\.\d+-\d+-\d+-\d+\/\d+)/,
        // 1.49-9201-1-3
        /^(\d+\.\d+-\d+-\d+-\d+)/,
        // 1.49-9201-1
        /^(\d+\.\d+-\d+-\d+)/,
        // 11-01-001-01/1
        /^(\d{1,2}-\d{2}-\d{3}-\d{2}(?:\/\d+)?)/,
        // 11-01-001-01
        /^(\d{1,2}-\d{2}-\d{3}-\d{2})/,
        // 11.01-001-01
        /^(\d{1,2}\.\d{2}-\d{3}-\d{2}(?:-\d+)?)/,
        // 11.01.001.01
        /^(\d{1,2}\.\d{2}\.\d{3}\.\d{2})/,
        // ГЭСН 11-01-001-01
        /^(?:ГЭСН|ФЕР|ТЕР|СН|МТСН|ТСН|МРР)?\s*(\d{1,2}[.-]\d{2}[.-]\d{3}[.-]\d{2}(?:-\d+)?(?:\/\d+)?)/i,
        // 1.2.3.4
        /^(\d+\.\d+\.\d+\.\d+)/,
        // 1.2-3-4
        /^(\d+\.\d+-\d+-\d+)/,
        // 1-2-3-4
        /^(\d+-\d+-\d+-\d+)/,
        // просто число
        /^(\d+)/
    ];
    
    for (const pattern of patterns) {
        const match = trimmed.match(pattern);
        if (match) {
            let code = match[1];
            code = code.replace(/[^0-9.\-\/]/g, '');
            if (code && code.length > 2) {
                const comment = trimmed.substring(match[0].length).trim();
                return { code, comment };
            }
        }
    }
    
    return { code: null, comment: trimmed };
}

// ==================== ОПРЕДЕЛЕНИЕ СТРУКТУРЫ ФАЙЛА ====================

function detectFileStructure(data) {
    console.log('\n🔍 ОПРЕДЕЛЕНИЕ СТРУКТУРЫ ФАЙЛА...');
    
    const structure = {
        type: 'unknown',
        headerRow: -1,
        startRow: -1,
        columns: {
            position: -1,
            code: -1,
            name: -1,
            unit: -1,
            quantity: -1,
            price: -1,
            coefficient: -1,
            amount: -1
        }
    };
    
    // Ключевые слова для поиска заголовков
    const headerKeywords = [
        '№ п/п', '№№ п/п', 'п/п',
        'шифр', 'расценки', 'код', 'ресурс',
        'наименование', 'работ', 'затрат',
        'ед. изм', 'единица измерения', 'ед изм',
        'кол-во', 'количество', 'объем',
        'цена', 'стоимость ед', 'расценка',
        'коэф', 'коэффициент', 'поправоч', 'к=',
        'всего затрат', 'сумма', 'итого'
    ];
    
    // Поиск строки с заголовками
    let bestHeaderRow = -1;
    let maxMatches = 0;
    
    for (let i = 0; i < Math.min(50, data.length); i++) {
        const row = data[i];
        if (!row) continue;
        
        const rowStr = row.map(c => String(c || '').toLowerCase()).join(' ');
        let matchCount = 0;
        
        for (const kw of headerKeywords) {
            if (rowStr.includes(kw.toLowerCase())) matchCount++;
        }
        
        if (matchCount > maxMatches) {
            maxMatches = matchCount;
            bestHeaderRow = i;
        }
    }
    
    if (bestHeaderRow !== -1 && maxMatches >= 2) {
        structure.headerRow = bestHeaderRow;
        console.log(`   📍 Заголовок найден на строке ${bestHeaderRow + 1} (совпадений: ${maxMatches})`);
        
        const headerRow = data[bestHeaderRow];
        
        // Определяем колонки по заголовкам
        for (let col = 0; col < headerRow.length; col++) {
            const cell = String(headerRow[col] || '').toLowerCase();
            
            if (cell.includes('п/п') || (cell.includes('№') && cell.includes('п'))) {
                structure.columns.position = col;
                console.log(`   📌 Колонка "№ п/п": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('шифр') || cell.includes('код') || cell.includes('расценки') || cell.includes('ресурс')) {
                structure.columns.code = col;
                console.log(`   📌 Колонка "Шифр/Код": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('наименование') || (cell.includes('работ') && !cell.includes('шифр'))) {
                structure.columns.name = col;
                console.log(`   📌 Колонка "Наименование": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('ед.изм') || cell.includes('единица измерения') || cell.includes('ед изм')) {
                structure.columns.unit = col;
                console.log(`   📌 Колонка "Ед.изм": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('кол-во') || cell.includes('количество') || cell.includes('объем')) {
                structure.columns.quantity = col;
                console.log(`   📌 Колонка "Кол-во": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('цена') || cell.includes('стоимость ед') || cell.includes('расценка')) {
                structure.columns.price = col;
                console.log(`   📌 Колонка "Цена": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('коэф') || cell.includes('коэффициент') || cell.includes('поправоч') || cell.includes('к=')) {
                structure.columns.coefficient = col;
                console.log(`   📌 Колонка "Коэф": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
            else if (cell.includes('всего затрат') || cell.includes('сумма') || cell.includes('итого')) {
                structure.columns.amount = col;
                console.log(`   📌 Колонка "Сумма": ${col + 1} (${String.fromCharCode(65 + col)})`);
            }
        }
    }
    
    // Если не нашли заголовок, используем стандартное расположение
    if (structure.headerRow === -1) {
        console.log('   ⚠️ Заголовок не найден, использую стандартное расположение колонок');
        structure.columns = {
            position: 0,
            code: 1,
            name: 2,
            unit: 3,
            quantity: 4,
            price: 5,
            coefficient: 6,
            amount: 8
        };
        structure.startRow = 0;
    } else {
        structure.startRow = structure.headerRow + 1;
    }
    
    // Определяем тип файла
    if (structure.columns.coefficient !== -1) {
        structure.type = 'full_estimate';
        console.log('   ✅ Тип файла: Полная смета (с коэффициентами)');
    } else if (structure.columns.amount !== -1) {
        structure.type = 'ks2_act';
        console.log('   ✅ Тип файла: Акт КС-2');
    } else {
        structure.type = 'simple_estimate';
        console.log('   ✅ Тип файла: Простая смета');
    }
    
    return structure;
}

// ==================== ПАРСИНГ ПОЗИЦИЙ ====================

function isSkippableRow(row) {
    if (!row || row.length === 0) return true;
    const firstCell = row[0] ? String(row[0]).toLowerCase() : '';
    const skipWords = ['итого', 'подраздел', 'раздел', 'составил', 'проверил', 'ндс', 'всего с ндс', 'всего по смете'];
    if (skipWords.some(word => firstCell.includes(word))) return true;
    return false;
}

function isPositionNumber(value) {
    if (!value && value !== 0) return false;
    const str = String(value).trim();
    if (str === '') return false;
    return /^\d+(\.\d+)?$/.test(str);
}

function parsePosition(row, structure, rowIndex) {
    const position = {
        rowNumber: rowIndex + 1,
        positionNumber: '',
        code: '',
        name: '',
        unit: 'шт',
        quantity: 0,
        price: 0,
        coefficient: 1,
        amount: 0,
        raw: {}
    };
    
    // Номер позиции
    if (structure.columns.position !== -1 && row[structure.columns.position] !== undefined) {
        position.positionNumber = String(row[structure.columns.position]).trim();
    } else if (row[0] !== undefined) {
        position.positionNumber = String(row[0]).trim();
    }
    
    // Код
    if (structure.columns.code !== -1 && row[structure.columns.code] !== undefined) {
        const codeRaw = String(row[structure.columns.code]).trim();
        const extracted = extractCodeFromString(codeRaw);
        position.code = extracted.code || codeRaw;
        position.raw.code = codeRaw;
    } else if (row[1] !== undefined) {
        const codeRaw = String(row[1]).trim();
        const extracted = extractCodeFromString(codeRaw);
        position.code = extracted.code || codeRaw;
    }
    
    // Наименование
    if (structure.columns.name !== -1 && row[structure.columns.name] !== undefined) {
        position.name = String(row[structure.columns.name]).trim();
    } else if (row[2] !== undefined) {
        position.name = String(row[2]).trim();
    } else if (position.raw.code) {
        // Если нет отдельной колонки для наименования, извлекаем из кода
        const extracted = extractCodeFromString(position.raw.code);
        if (extracted.comment) {
            position.name = extracted.comment;
            position.code = extracted.code || position.code;
        }
    }
    
    // Единица измерения
    if (structure.columns.unit !== -1 && row[structure.columns.unit] !== undefined) {
        position.unit = extractUnit(row[structure.columns.unit]);
    } else if (row[3] !== undefined) {
        position.unit = extractUnit(row[3]);
    }
    
    // Количество
    if (structure.columns.quantity !== -1 && row[structure.columns.quantity] !== undefined) {
        position.quantity = parseNumber(row[structure.columns.quantity]);
    } else if (row[4] !== undefined) {
        position.quantity = parseNumber(row[4]);
    }
    
    // Цена
    if (structure.columns.price !== -1 && row[structure.columns.price] !== undefined) {
        position.price = parseNumber(row[structure.columns.price]);
    } else if (row[5] !== undefined) {
        position.price = parseNumber(row[5]);
    }
    
    // Коэффициент
    if (structure.columns.coefficient !== -1 && row[structure.columns.coefficient] !== undefined) {
        const coeff = parseNumberWithComma(row[structure.columns.coefficient]);
        if (coeff !== null && coeff > 0) {
            position.coefficient = coeff;
        }
    } else if (row[6] !== undefined) {
        const coeff = parseNumberWithComma(row[6]);
        if (coeff !== null && coeff > 0) {
            position.coefficient = coeff;
        }
    }
    
    // Сумма
    if (structure.columns.amount !== -1 && row[structure.columns.amount] !== undefined) {
        position.amount = parseNumber(row[structure.columns.amount]);
    } else if (row[8] !== undefined) {
        position.amount = parseNumber(row[8]);
    }
    
    // Если сумма не указана, вычисляем
    if (position.amount === 0 && position.quantity !== 0 && position.price !== 0) {
        position.amount = position.quantity * position.price * position.coefficient;
    }
    
    // Округляем до 2 знаков
    position.amount = Math.round(position.amount * 100) / 100;
    position.price = Math.round(position.price * 100) / 100;
    position.quantity = Math.round(position.quantity * 1000) / 1000;
    
    return position;
}

// ==================== ОСНОВНАЯ ФУНКЦИЯ ПАРСИНГА ====================

function parseEstimate(fileBuffer) {
    console.log('\n' + '='.repeat(70));
    console.log('🔍 УНИВЕРСАЛЬНЫЙ ПАРСЕР СМЕТ - v2.0');
    console.log('='.repeat(70));
    
    try {
        const workbook = XLSX.read(fileBuffer, { type: 'buffer', cellDates: true });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        
        console.log(`📄 Лист: ${sheetName}, всего строк: ${data.length}`);
        
        // Вывод первых строк для отладки
        console.log('\n📋 ПЕРВЫЕ 15 СТРОК ФАЙЛА:');
        for (let i = 0; i < Math.min(15, data.length); i++) {
            const row = data[i];
            if (row && row.length > 0) {
                const preview = [];
                for (let j = 0; j < Math.min(10, row.length); j++) {
                    const cell = row[j];
                    if (cell && String(cell).trim() !== '') {
                        preview.push(`[${j}]=${String(cell).substring(0, 30)}`);
                    }
                }
                if (preview.length > 0) {
                    console.log(`  Строка ${i + 1}: ${preview.join(', ')}`);
                }
            }
        }
        
        // Определяем структуру файла
        const structure = detectFileStructure(data);
        
        if (structure.startRow === -1) {
            console.log('❌ Не удалось определить структуру файла');
            return {
                success: false,
                error: 'Не удалось определить структуру файла',
                positions: [],
                totalAmount: 0
            };
        }
        
        // Парсим позиции
        const positions = [];
        let i = structure.startRow;
        
        console.log(`\n📊 НАЧАЛО ПАРСИНГА с строки ${i + 1}...\n`);
        
        while (i < data.length) {
            const row = data[i];
            if (!row) { i++; continue; }
            
            // Пропускаем служебные строки
            if (isSkippableRow(row)) { i++; continue; }
            
            // Проверяем, является ли строка позицией
            const firstCell = row[structure.columns.position] !== undefined ? row[structure.columns.position] : row[0];
            
            if (isPositionNumber(firstCell)) {
                const position = parsePosition(row, structure, i);
                
                if (position.name && position.name !== '' && position.name.length > 2) {
                    console.log(`\n📌 Позиция ${position.positionNumber}:`);
                    console.log(`   Код: ${position.code || '-'}`);
                    console.log(`   Наименование: ${position.name.substring(0, 60)}`);
                    console.log(`   Кол-во: ${position.quantity}, ${position.unit}, Цена: ${position.price.toLocaleString('ru-RU')} ₽`);
                    if (position.coefficient !== 1) console.log(`   Коэффициент: ${position.coefficient}`);
                    console.log(`   Сумма: ${position.amount.toLocaleString('ru-RU')} ₽`);
                    
                    positions.push(position);
                }
            }
            
            i++;
        }
        
        // Подсчет итогов
        const totalAmount = positions.reduce((sum, p) => sum + p.amount, 0);
        const totalQuantity = positions.reduce((sum, p) => sum + p.quantity, 0);
        
        console.log('\n' + '='.repeat(70));
        console.log(`📊 РЕЗУЛЬТАТЫ ПАРСИНГА:`);
        console.log(`   Всего позиций: ${positions.length}`);
        console.log(`   Общее количество: ${totalQuantity.toLocaleString('ru-RU')} ${positions[0]?.unit || 'шт'}`);
        console.log(`   Общая сумма: ${totalAmount.toLocaleString('ru-RU')} ₽`);
        console.log('='.repeat(70) + '\n');
        
        return {
            success: true,
            sheetName: sheetName,
            structure: structure,
            positions: positions,
            totalAmount: totalAmount,
            totalAmountFormatted: totalAmount.toLocaleString('ru-RU'),
            stats: {
                totalPositions: positions.length,
                totalQuantity: totalQuantity,
                totalAmount: totalAmount
            }
        };
        
    } catch (error) {
        console.error('❌ Ошибка в парсере:', error);
        return {
            success: false,
            error: error.message,
            positions: [],
            totalAmount: 0
        };
    }
}

module.exports = { parseEstimate };