const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const XLSX = require('xlsx');
const fs = require('fs');

// Подключаем парсер
const { parseEstimate } = require('./estimate-parser');

const app = express();
const PORT = 8080;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'web')));

const upload = multer({ dest: 'uploads/' });

// ============ Инициализация SQLite ============
const db = new sqlite3.Database('estimates.db');

db.serialize(() => {
  // Создаем таблицу проектов
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      client TEXT,
      object_address TEXT,
      contract_number TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Создаем таблицу ks2_items
  db.run(`
    CREATE TABLE IF NOT EXISTS ks2_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      position_number TEXT,
      code TEXT,
      work_name TEXT NOT NULL,
      quantity REAL DEFAULT 0,
      unit TEXT DEFAULT 'шт',
      coefficient REAL DEFAULT 1,
      unit_price REAL DEFAULT 0,
      total_price REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `);

  // Создаем индексы
  db.run(`CREATE INDEX IF NOT EXISTS idx_ks2_items_project_id ON ks2_items(project_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_ks2_items_position ON ks2_items(project_id, position_number)`);

  console.log('✅ База данных инициализирована');
});

// ============ Вспомогательные функции ============
function calculateTotalPrice(quantity, coefficient, unitPrice) {
  const qty = parseFloat(quantity) || 0;
  const coeff = parseFloat(coefficient) || 1;
  const price = parseFloat(unitPrice) || 0;
  const total = qty * coeff * price;
  return Math.round(total * 100) / 100;
}

// ============ API Проекты ============

app.get('/api/projects', (req, res) => {
  db.all('SELECT * FROM projects ORDER BY created_at DESC', (err, projects) => {
    if (err) {
      res.status(500).json({ success: false, message: err.message });
      return;
    }
    res.json({ success: true, data: projects });
  });
});

app.get('/api/projects/:id', (req, res) => {
  db.get('SELECT * FROM projects WHERE id = ?', [req.params.id], (err, project) => {
    if (err) {
      res.status(500).json({ success: false, message: err.message });
      return;
    }
    if (!project) {
      res.status(404).json({ success: false, message: 'Проект не найден' });
      return;
    }
    res.json({ success: true, data: project });
  });
});

app.post('/api/projects', (req, res) => {
  const { name, client, object_address, contract_number } = req.body;
  db.run(
    `INSERT INTO projects (name, client, object_address, contract_number) VALUES (?, ?, ?, ?)`,
    [name, client || '', object_address || '', contract_number || ''],
    function(err) {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      res.status(201).json({ success: true, data: { id: this.lastID, name } });
    }
  );
});

app.delete('/api/projects/:id', (req, res) => {
  db.run('DELETE FROM projects WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ success: false, message: err.message });
      return;
    }
    res.json({ success: true, message: 'Проект удален' });
  });
});

// ============ API КС-2 Позиции ============

app.get('/api/projects/:projectId/ks2', (req, res) => {
  const query = `
    SELECT * FROM ks2_items 
    WHERE project_id = ?
    ORDER BY CAST(position_number AS INTEGER), position_number, id
  `;
  
  db.all(query, [req.params.projectId], (err, items) => {
    if (err) {
      res.status(500).json({ success: false, message: err.message });
      return;
    }
    
    let grandTotal = 0;
    items.forEach(item => {
      grandTotal += item.total_price || 0;
    });
    
    res.json({ 
      success: true, 
      data: { 
        items, 
        summary: {
          grandTotal: Math.round(grandTotal * 100) / 100,
          totalItems: items.length
        }
      } 
    });
  });
});

app.post('/api/ks2-items', (req, res) => {
  const { 
    project_id, position_number, code, work_name, 
    quantity, unit, coefficient, unit_price
  } = req.body;
  
  const total_price = calculateTotalPrice(quantity, coefficient, unit_price);
  
  db.run(
    `INSERT INTO ks2_items (
      project_id, position_number, code, work_name, 
      quantity, unit, coefficient, unit_price, total_price
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project_id, 
      position_number || null, 
      code || '', 
      work_name,
      quantity || 0, 
      unit || 'шт', 
      coefficient || 1, 
      unit_price || 0, 
      total_price
    ],
    function(err) {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      res.status(201).json({ success: true, data: { id: this.lastID, total_price } });
    }
  );
});

app.put('/api/ks2-items/:id', (req, res) => {
  const { field, value } = req.body;
  
  db.get('SELECT quantity, coefficient, unit_price FROM ks2_items WHERE id = ?', [req.params.id], (err, item) => {
    if (err || !item) {
      res.status(404).json({ success: false, message: 'Позиция не найдена' });
      return;
    }
    
    let newQuantity = item.quantity;
    let newCoefficient = item.coefficient;
    let newUnitPrice = item.unit_price;
    let newValue = value;
    
    if (field === 'quantity') {
      newQuantity = parseFloat(value) || 0;
      newValue = newQuantity;
    } else if (field === 'coefficient') {
      newCoefficient = parseFloat(value) || 0;
      newValue = newCoefficient;
    } else if (field === 'unit_price') {
      newUnitPrice = parseFloat(value) || 0;
      newValue = newUnitPrice;
    } else if (field === 'position_number') {
      newValue = value;
    } else if (field === 'code') {
      newValue = String(value);
    } else if (field === 'work_name') {
      newValue = String(value);
    } else if (field === 'unit') {
      newValue = String(value);
    }
    
    const newTotal = calculateTotalPrice(newQuantity, newCoefficient, newUnitPrice);
    
    if (field === 'quantity' || field === 'coefficient' || field === 'unit_price') {
      db.run(`UPDATE ks2_items SET ${field} = ?, total_price = ? WHERE id = ?`, 
        [newValue, newTotal, req.params.id], 
        function(err) {
          if (err) {
            res.status(500).json({ success: false, message: err.message });
            return;
          }
          res.json({ success: true, data: { total_price: newTotal } });
        });
    } else {
      db.run(`UPDATE ks2_items SET ${field} = ? WHERE id = ?`, 
        [newValue, req.params.id], 
        function(err) {
          if (err) {
            res.status(500).json({ success: false, message: err.message });
            return;
          }
          res.json({ success: true });
        });
    }
  });
});

app.delete('/api/ks2-items/:id', (req, res) => {
  db.run('DELETE FROM ks2_items WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ success: false, message: err.message });
      return;
    }
    res.json({ success: true, message: 'Позиция удалена' });
  });
});

// ============ API Импорт из Excel (НОВЫЙ УНИВЕРСАЛЬНЫЙ) ============

// Предпросмотр файла
app.post('/api/estimate/preview', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Файл не загружен' });
  }
  
  try {
    const fileBuffer = fs.readFileSync(req.file.path);
    const parseResult = parseEstimate(fileBuffer);
    
    fs.unlinkSync(req.file.path);
    
    if (!parseResult.success) {
      return res.json({ success: false, message: parseResult.error });
    }
    
    res.json({
      success: true,
      data: {
        preview: parseResult.positions.slice(0, 10),
        total: parseResult.positions.length,
        summary: {
          totalItems: parseResult.positions.length,
          totalSum: parseResult.totalAmount
        },
        structure: parseResult.structure
      }
    });
    
  } catch (error) {
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

// Импорт файла
app.post('/api/estimate/import', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Файл не загружен' });
  }
  
  const projectId = req.body.projectId;
  
  if (!projectId) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ success: false, message: 'ID проекта не указан' });
  }
  
  try {
    const fileBuffer = fs.readFileSync(req.file.path);
    const parseResult = parseEstimate(fileBuffer);
    
    if (!parseResult.success) {
      fs.unlinkSync(req.file.path);
      return res.json({ success: false, message: parseResult.error });
    }
    
    if (parseResult.positions.length === 0) {
      fs.unlinkSync(req.file.path);
      return res.json({ success: false, message: 'Не найдено позиций в файле' });
    }
    
    // Сохраняем в базу
    let imported = 0;
    const errors = [];
    
    const stmt = db.prepare(`
      INSERT INTO ks2_items (
        project_id, position_number, code, work_name, 
        quantity, unit, coefficient, unit_price, total_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    for (const pos of parseResult.positions) {
      stmt.run([
        projectId,
        pos.positionNumber || null,
        pos.code || '',
        pos.name || '',
        pos.quantity || 0,
        pos.unit || 'шт',
        pos.coefficient || 1,
        pos.price || 0,
        pos.amount || 0
      ], (err) => {
        if (err) {
          errors.push(`${pos.positionNumber}: ${err.message}`);
        } else {
          imported++;
        }
      });
    }
    
    stmt.finalize();
    fs.unlinkSync(req.file.path);
    
    res.json({
      success: true,
      message: `Импортировано ${imported} позиций из ${parseResult.positions.length}`,
      imported: imported,
      total: parseResult.positions.length,
      totalAmount: parseResult.totalAmount,
      errors: errors,
      preview: parseResult.positions.slice(0, 5)
    });
    
  } catch (error) {
    console.error('Import error:', error);
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

// Экспорт в Excel
app.get('/api/projects/:projectId/export', (req, res) => {
  db.get('SELECT * FROM projects WHERE id = ?', [req.params.projectId], (err, project) => {
    db.all(
      `SELECT * FROM ks2_items WHERE project_id = ? ORDER BY CAST(position_number AS INTEGER), position_number`,
      [req.params.projectId],
      (err, items) => {
        if (err) {
          res.status(500).json({ success: false, message: err.message });
          return;
        }
        
        const excelData = [];
        
        // Заголовки
        excelData.push({
          '№ п/п': '№ п/п',
          'Шифр': 'Шифр',
          'Наименование работ': 'Наименование работ',
          'Кол-во': 'Кол-во',
          'Ед.': 'Ед.',
          'Коэф.': 'Коэф.',
          'Цена': 'Цена, руб.',
          'Сумма': 'Сумма, руб.'
        });
        
        let grandTotal = 0;
        let counter = 1;
        
        items.forEach(item => {
          grandTotal += item.total_price || 0;
          excelData.push({
            '№ п/п': counter++,
            'Шифр': item.code || '',
            'Наименование работ': item.work_name,
            'Кол-во': item.quantity,
            'Ед.': item.unit,
            'Коэф.': item.coefficient,
            'Цена': item.unit_price,
            'Сумма': item.total_price || 0
          });
        });
        
        excelData.push({});
        excelData.push({
          '№ п/п': '',
          'Шифр': '',
          'Наименование работ': 'ИТОГО:',
          'Кол-во': '',
          'Ед.': '',
          'Коэф.': '',
          'Цена': '',
          'Сумма': grandTotal
        });
        
        const ws = XLSX.utils.json_to_sheet(excelData, { skipHeader: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'КС-2');
        
        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        
        const fileName = `КС-2_${project?.name || 'project'}_${req.params.projectId}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
        res.send(buffer);
      }
    );
  });
});

// Тестовые данные
app.post('/api/seed', (req, res) => {
  db.run(
    `INSERT INTO projects (name, client, object_address) VALUES (?, ?, ?)`,
    ['Тестовый проект', 'ООО "СтройИнвест"', 'г. Москва, ул. Строителей, 15'],
    function(err) {
      if (err) {
        res.json({ success: false, message: err.message });
        return;
      }
      res.json({ success: true, message: 'Тестовый проект создан', projectId: this.lastID });
    }
  );
});

app.listen(PORT, () => {
  console.log(`✅ Сервер запущен на http://localhost:${PORT}`);
  console.log(`📱 API: http://localhost:${PORT}/api`);
  console.log(`💾 База: estimates.db`);
  console.log(`📁 Парсер: estimate-parser.js`);
});