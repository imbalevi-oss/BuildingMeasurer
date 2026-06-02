const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const XLSX = require('xlsx');
const fs = require('fs');

// Подключаем универсальный парсер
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
  // Таблица проектов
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

  // Таблица помещений
  db.run(`
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `);

  // Таблица замеров (по категориям)
  db.run(`
    CREATE TABLE IF NOT EXISTS measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      material TEXT NOT NULL,
      area REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    )
  `);

  // Таблица позиций КС-2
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
      category TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `);

  // Создаем индексы
  db.run(`CREATE INDEX IF NOT EXISTS idx_rooms_project ON rooms(project_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_measurements_room ON measurements(room_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_ks2_items_project ON ks2_items(project_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_ks2_items_code ON ks2_items(code)`);

  console.log('✅ База данных инициализирована');
  console.log('   - Таблица projects');
  console.log('   - Таблица rooms');
  console.log('   - Таблица measurements');
  console.log('   - Таблица ks2_items');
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
    
    const projectsWithData = [];
    let completed = 0;
    
    if (projects.length === 0) {
      res.json({ success: true, data: [] });
      return;
    }
    
    projects.forEach(project => {
      db.all('SELECT * FROM rooms WHERE project_id = ? ORDER BY id', [project.id], (err, rooms) => {
        if (err) {
          res.status(500).json({ success: false, message: err.message });
          return;
        }
        
        let roomsCompleted = 0;
        const roomsWithData = [];
        
        if (rooms.length === 0) {
          projectsWithData.push({
            id: project.id,
            name: project.name,
            client: project.client,
            object_address: project.object_address,
            contract_number: project.contract_number,
            created_at: project.created_at,
            rooms: []
          });
          completed++;
          
          if (completed === projects.length) {
            res.json({ success: true, data: projectsWithData });
          }
          return;
        }
        
        rooms.forEach(room => {
          db.all('SELECT * FROM measurements WHERE room_id = ? ORDER BY category, id', [room.id], (err, measurements) => {
            if (err) {
              res.status(500).json({ success: false, message: err.message });
              return;
            }
            
            const measurementsByCategory = {
              "Пол": [],
              "Потолок": [],
              "Стены": [],
              "Окна": [],
              "Двери": [],
              "Кабель": [],
              "Канал": []
            };
            
            measurements.forEach(m => {
              if (measurementsByCategory[m.category]) {
                measurementsByCategory[m.category].push({
                  id: m.id,
                  material: m.material,
                  area: m.area
                });
              }
            });
            
            roomsWithData.push({
              id: room.id,
              name: room.name,
              projectId: room.project_id,
              measurements: measurementsByCategory
            });
            
            roomsCompleted++;
            
            if (roomsCompleted === rooms.length) {
              projectsWithData.push({
                id: project.id,
                name: project.name,
                client: project.client,
                object_address: project.object_address,
                contract_number: project.contract_number,
                created_at: project.created_at,
                rooms: roomsWithData
              });
              completed++;
              
              if (completed === projects.length) {
                res.json({ success: true, data: projectsWithData });
              }
            }
          });
        });
      });
    });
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
    
    db.all('SELECT * FROM rooms WHERE project_id = ? ORDER BY id', [project.id], (err, rooms) => {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      
      let roomsCompleted = 0;
      const roomsWithData = [];
      
      if (rooms.length === 0) {
        res.json({ success: true, data: { ...project, rooms: [] } });
        return;
      }
      
      rooms.forEach(room => {
        db.all('SELECT * FROM measurements WHERE room_id = ? ORDER BY category, id', [room.id], (err, measurements) => {
          if (err) {
            res.status(500).json({ success: false, message: err.message });
            return;
          }
          
          const measurementsByCategory = {
            "Пол": [],
            "Потолок": [],
            "Стены": [],
            "Окна": [],
            "Двери": [],
            "Кабель": [],
            "Канал": []
          };
          
          measurements.forEach(m => {
            if (measurementsByCategory[m.category]) {
              measurementsByCategory[m.category].push({
                id: m.id,
                material: m.material,
                area: m.area
              });
            }
          });
          
          roomsWithData.push({
            id: room.id,
            name: room.name,
            projectId: room.project_id,
            measurements: measurementsByCategory
          });
          
          roomsCompleted++;
          
          if (roomsCompleted === rooms.length) {
            res.json({ success: true, data: { ...project, rooms: roomsWithData } });
          }
        });
      });
    });
  });
});

app.post('/api/projects', (req, res) => {
  const { name, client, object_address, contract_number } = req.body;
  
  if (!name || name.trim() === '') {
    res.status(400).json({ success: false, message: 'Название проекта обязательно' });
    return;
  }
  
  db.run(
    `INSERT INTO projects (name, client, object_address, contract_number) VALUES (?, ?, ?, ?)`,
    [name.trim(), client || '', object_address || '', contract_number || ''],
    function(err) {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      res.status(201).json({ success: true, data: { id: this.lastID, name: name.trim() } });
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

// ============ API Помещения ============

app.post('/api/projects/:projectId/rooms', (req, res) => {
  const { name } = req.body;
  const projectId = req.params.projectId;
  
  if (!name || name.trim() === '') {
    res.status(400).json({ success: false, message: 'Название помещения обязательно' });
    return;
  }
  
  db.run(
    'INSERT INTO rooms (project_id, name) VALUES (?, ?)',
    [projectId, name.trim()],
    function(err) {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      
      res.status(201).json({ 
        success: true, 
        data: { 
          id: this.lastID, 
          name: name.trim(), 
          projectId: projectId,
          measurements: {
            "Пол": [],
            "Потолок": [],
            "Стены": [],
            "Окна": [],
            "Двери": [],
            "Кабель": [],
            "Канал": []
          }
        } 
      });
    }
  );
});

app.delete('/api/rooms/:roomId', (req, res) => {
  db.run('DELETE FROM rooms WHERE id = ?', [req.params.roomId], function(err) {
    if (err) {
      res.status(500).json({ success: false, message: err.message });
      return;
    }
    res.json({ success: true, message: 'Помещение удалено' });
  });
});

// ============ API Замеры ============

app.post('/api/rooms/:roomId/measurements/:category', (req, res) => {
  const { material, area } = req.body;
  const roomId = req.params.roomId;
  const category = req.params.category;
  
  const validCategories = ["Пол", "Потолок", "Стены", "Окна", "Двери", "Кабель", "Канал"];
  if (!validCategories.includes(category)) {
    res.status(400).json({ success: false, message: 'Некорректная категория' });
    return;
  }
  
  if (!material || material.trim() === '') {
    res.status(400).json({ success: false, message: 'Материал обязателен' });
    return;
  }
  
  const areaNum = parseFloat(area);
  if (isNaN(areaNum) || areaNum <= 0) {
    res.status(400).json({ success: false, message: 'Введите корректную площадь' });
    return;
  }
  
  db.run(
    'INSERT INTO measurements (room_id, category, material, area) VALUES (?, ?, ?, ?)',
    [roomId, category, material.trim(), areaNum],
    function(err) {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      
      res.status(201).json({ 
        success: true, 
        data: { 
          id: this.lastID, 
          material: material.trim(), 
          area: areaNum 
        } 
      });
    }
  );
});

app.delete('/api/rooms/:roomId/measurements/:category/:measurementId', (req, res) => {
  db.run('DELETE FROM measurements WHERE id = ? AND room_id = ? AND category = ?', 
    [req.params.measurementId, req.params.roomId, req.params.category], 
    function(err) {
      if (err) {
        res.status(500).json({ success: false, message: err.message });
        return;
      }
      res.json({ success: true, message: 'Замер удален' });
    }
  );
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
    quantity, unit, coefficient, unit_price, category
  } = req.body;
  
  if (!work_name || work_name.trim() === '') {
    res.status(400).json({ success: false, message: 'Наименование работы обязательно' });
    return;
  }
  
  const total_price = calculateTotalPrice(quantity, coefficient, unit_price);
  
  db.run(
    `INSERT INTO ks2_items (
      project_id, position_number, code, work_name, 
      quantity, unit, coefficient, unit_price, total_price, category
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project_id, 
      position_number || null, 
      code || '', 
      work_name.trim(),
      quantity || 0, 
      unit || 'шт', 
      coefficient || 1, 
      unit_price || 0, 
      total_price,
      category || null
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
  
  const allowedFields = ['position_number', 'code', 'work_name', 'quantity', 'unit', 'coefficient', 'unit_price', 'category'];
  if (!allowedFields.includes(field)) {
    res.status(400).json({ success: false, message: 'Недопустимое поле для обновления' });
    return;
  }
  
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
      newValue = value || null;
    } else if (field === 'code') {
      newValue = String(value || '');
    } else if (field === 'work_name') {
      newValue = String(value || '');
    } else if (field === 'unit') {
      newValue = String(value || 'шт');
    } else if (field === 'category') {
      newValue = String(value || '');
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

// ============ API Импорт из Excel ============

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
        }
      }
    });
    
  } catch (error) {
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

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

// ============ API Экспорт ============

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
        
        excelData.push({ 'A': 'АКТ О ПРИЕМКЕ ВЫПОЛНЕННЫХ РАБОТ (КС-2)', 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
        excelData.push({ 'A': '', 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
        if (project) {
          if (project.object_address) excelData.push({ 'A': `Объект: ${project.object_address}`, 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
          if (project.client) excelData.push({ 'A': `Заказчик: ${project.client}`, 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
          if (project.contract_number) excelData.push({ 'A': `Договор: ${project.contract_number}`, 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
        }
        excelData.push({ 'A': '', 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
        
        excelData.push({
          'A': '№ п/п',
          'B': 'Шифр',
          'C': 'Наименование работ и затрат',
          'D': 'Ед. изм.',
          'E': 'Кол-во',
          'F': 'Цена за ед.',
          'G': 'Коэф.',
          'H': 'Сумма, руб.'
        });
        
        let grandTotal = 0;
        let counter = 1;
        
        for (const item of items) {
          const total = item.total_price || 0;
          grandTotal += total;
          
          excelData.push({
            'A': counter++,
            'B': item.code || '',
            'C': item.work_name,
            'D': item.unit,
            'E': item.quantity,
            'F': item.unit_price,
            'G': item.coefficient !== 1 ? item.coefficient : '',
            'H': total
          });
        }
        
        excelData.push({ 'A': '', 'B': '', 'C': '', 'D': '', 'E': '', 'F': '', 'G': '', 'H': '' });
        excelData.push({
          'A': '',
          'B': '',
          'C': 'ИТОГО:',
          'D': '',
          'E': '',
          'F': '',
          'G': '',
          'H': grandTotal
        });
        
        const ws = XLSX.utils.json_to_sheet(excelData, { skipHeader: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'КС-2');
        
        ws['!cols'] = [
          { wch: 8 }, { wch: 15 }, { wch: 50 }, { wch: 10 }, { wch: 12 }, { wch: 15 }, { wch: 8 }, { wch: 18 }
        ];
        
        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        
        const fileName = `КС-2_${project?.name?.replace(/[<>:"/\\|?*]/g, '_') || 'project'}_${req.params.projectId}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
        res.send(buffer);
      }
    );
  });
});

// ============ Тестовые данные ============

app.post('/api/seed', (req, res) => {
  db.run(
    `INSERT INTO projects (name, client, object_address, contract_number) VALUES (?, ?, ?, ?)`,
    ['Тестовый проект', 'ООО "СтройИнвест"', 'г. Москва, ул. Строителей, 15', 'Д-2024-001'],
    function(err) {
      if (err) {
        res.json({ success: false, message: err.message });
        return;
      }
      
      const projectId = this.lastID;
      
      // Добавляем тестовое помещение
      db.run(
        'INSERT INTO rooms (project_id, name) VALUES (?, ?)',
        [projectId, 'Комната 1'],
        function(err) {
          if (err) {
            res.json({ success: false, message: err.message });
            return;
          }
          
          const roomId = this.lastID;
          
          // Добавляем тестовые замеры
          const testMeasurements = [
            { category: 'Пол', material: 'Ламинат', area: 25.5 },
            { category: 'Стены', material: 'Штукатурка', area: 45.0 },
            { category: 'Потолок', material: 'Натяжной', area: 25.5 }
          ];
          
          const stmt = db.prepare(
            'INSERT INTO measurements (room_id, category, material, area) VALUES (?, ?, ?, ?)'
          );
          
          for (const m of testMeasurements) {
            stmt.run([roomId, m.category, m.material, m.area]);
          }
          
          stmt.finalize();
          
          res.json({ 
            success: true, 
            message: 'Тестовый проект создан с помещением и замерами', 
            projectId: projectId,
            roomId: roomId
          });
        }
      );
    }
  );
});

// ============ Запуск сервера ============
app.listen(PORT, () => {
  console.log('\n' + '='.repeat(50));
  console.log(`✅ СЕРВЕР УСПЕШНО ЗАПУЩЕН`);
  console.log('='.repeat(50));
  console.log(`🌐 Адрес: http://localhost:${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api`);
  console.log(`💾 База данных: estimates.db`);
  console.log('='.repeat(50));
  console.log('\n📋 Доступные эндпоинты:');
  console.log('   GET    /api/projects                     - список проектов');
  console.log('   GET    /api/projects/:id                 - проект по ID');
  console.log('   POST   /api/projects                     - создать проект');
  console.log('   DELETE /api/projects/:id                 - удалить проект');
  console.log('   POST   /api/projects/:projectId/rooms    - создать помещение');
  console.log('   DELETE /api/rooms/:roomId                - удалить помещение');
  console.log('   POST   /api/rooms/:roomId/measurements/:category - добавить замер');
  console.log('   DELETE /api/rooms/:roomId/measurements/:category/:measurementId - удалить замер');
  console.log('   GET    /api/projects/:projectId/ks2      - позиции сметы');
  console.log('   POST   /api/ks2-items                    - добавить позицию');
  console.log('   PUT    /api/ks2-items/:id                - обновить позицию');
  console.log('   DELETE /api/ks2-items/:id                - удалить позицию');
  console.log('   POST   /api/estimate/preview             - предпросмотр Excel');
  console.log('   POST   /api/estimate/import              - импорт из Excel');
  console.log('   GET    /api/projects/:id/export          - экспорт в Excel');
  console.log('   POST   /api/seed                         - тестовые данные');
  console.log('='.repeat(50) + '\n');
});