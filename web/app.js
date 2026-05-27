const API_URL = 'http://localhost:8080/api';

let currentProjectId = null;
let currentProject = null;
let editingItemId = null;
let editingField = null;
let previewData = null;

// ============ ШАГ 1: Проекты ============
async function loadProjects() {
    try {
        const response = await fetch(`${API_URL}/projects`);
        const result = await response.json();
        
        if (result.success) {
            displayProjects(result.data);
        } else {
            document.getElementById('projectsList').innerHTML = 
                '<div class="empty-state">❌ Ошибка загрузки проектов</div>';
        }
    } catch (error) {
        console.error('Error loading projects:', error);
        document.getElementById('projectsList').innerHTML = 
            '<div class="empty-state">❌ Ошибка подключения к серверу. Убедитесь, что сервер запущен на порту 8080</div>';
    }
}

function displayProjects(projects) {
    const container = document.getElementById('projectsList');
    
    if (!projects || projects.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                🏗️ Нет проектов<br>
                <small>Нажмите "Новый проект" чтобы начать работу</small>
            </div>`;
        return;
    }
    
    container.innerHTML = projects.map(project => `
        <div class="project-card" onclick="selectProject(${project.id})">
            <h3>${escapeHtml(project.name)}</h3>
            ${project.client ? `<div class="meta">👤 ${escapeHtml(project.client)}</div>` : ''}
            ${project.object_address ? `<div class="meta">📍 ${escapeHtml(project.object_address)}</div>` : ''}
            <div class="meta">📅 ${new Date(project.created_at).toLocaleDateString('ru-RU')}</div>
            <div class="actions" style="margin-top: 12px;">
                <button class="btn btn-primary btn-small" onclick="event.stopPropagation(); selectProject(${project.id})">
                    📂 Открыть
                </button>
                <button class="btn btn-danger btn-small" onclick="event.stopPropagation(); deleteProject(${project.id})">
                    🗑️
                </button>
            </div>
        </div>
    `).join('');
}

function showCreateProjectDialog() {
    document.getElementById('projectName').value = '';
    document.getElementById('projectClient').value = '';
    document.getElementById('projectAddress').value = '';
    document.getElementById('projectContract').value = '';
    document.getElementById('modalProject').style.display = 'flex';
}

async function createProject() {
    const name = document.getElementById('projectName').value.trim();
    if (!name) {
        alert('Введите название проекта');
        return;
    }
    
    const project = {
        name: name,
        client: document.getElementById('projectClient').value,
        object_address: document.getElementById('projectAddress').value,
        contract_number: document.getElementById('projectContract').value
    };
    
    try {
        const response = await fetch(`${API_URL}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(project)
        });
        
        const result = await response.json();
        
        if (result.success) {
            closeProjectModal();
            await selectProject(result.data.id);
        } else {
            alert('Ошибка: ' + result.message);
        }
    } catch (error) {
        alert('Ошибка: ' + error.message);
    }
}

function closeProjectModal() {
    document.getElementById('modalProject').style.display = 'none';
}

async function deleteProject(id) {
    if (!confirm('Удалить проект? Все позиции КС-2 будут удалены!')) return;
    
    try {
        await fetch(`${API_URL}/projects/${id}`, { method: 'DELETE' });
        await loadProjects();
        if (currentProjectId === id) {
            goToProjects();
        }
    } catch (error) {
        alert('Ошибка при удалении: ' + error.message);
    }
}

// ============ ШАГ 2: Выбор проекта и переход к смете ============
async function selectProject(projectId) {
    currentProjectId = projectId;
    
    try {
        // Загружаем данные проекта
        const response = await fetch(`${API_URL}/projects/${projectId}`);
        const result = await response.json();
        
        if (result.success) {
            currentProject = result.data;
            document.getElementById('estimateProjectName').innerHTML = `📋 ${escapeHtml(currentProject.name)}`;
            document.getElementById('estimateProjectDetails').innerHTML = `
                ${currentProject.client ? `Заказчик: ${escapeHtml(currentProject.client)}` : ''}
                ${currentProject.object_address ? ` | Объект: ${escapeHtml(currentProject.object_address)}` : ''}
                ${currentProject.contract_number ? ` | Договор: ${escapeHtml(currentProject.contract_number)}` : ''}
            `;
        }
        
        // Загружаем позиции сметы
        await loadKS2Items();
        
        // Переходим на страницу сметы
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById('pageEstimate').classList.add('active');
    } catch (error) {
        alert('Ошибка загрузки проекта: ' + error.message);
    }
}

function goToProjects() {
    currentProjectId = null;
    currentProject = null;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('pageProjects').classList.add('active');
    loadProjects();
}

// ============ Работа со сметой ============
async function loadKS2Items() {
    if (!currentProjectId) return;
    
    try {
        const response = await fetch(`${API_URL}/projects/${currentProjectId}/ks2`);
        const result = await response.json();
        
        if (result.success) {
            displayKS2Table(result.data);
            updateTotals(result.data.summary);
        }
    } catch (error) {
        console.error('Error loading items:', error);
        document.getElementById('estimateTableBody').innerHTML = 
            '<tr><td colspan="9" class="empty-state">❌ Ошибка загрузки позиций</td></tr>';
    }
}

function displayKS2Table(data) {
    const tbody = document.getElementById('estimateTableBody');
    const tfoot = document.getElementById('estimateTableFooter');
    const items = data.items;
    
    if (!items || items.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    📭 Нет позиций<br>
                    <small>Добавьте первую позицию вручную или импортируйте из Excel</small>
                </td>
            </tr>`;
        tfoot.style.display = 'none';
        return;
    }
    
    let html = '';
    items.forEach(item => {
        html += `
            <tr data-id="${item.id}">
                <td class="editable-cell" onclick="editField(${item.id}, 'position_number', ${item.position_number || ''})">
                    ${item.position_number || '-'}
                </td>
                <td class="editable-cell" onclick="editField(${item.id}, 'code', '${escapeHtml(item.code || '')}')">
                    ${escapeHtml(item.code || '-')}
                </td>
                <td class="editable-cell" onclick="editField(${item.id}, 'work_name', '${escapeHtml(item.work_name)}')">
                    ${escapeHtml(item.work_name)}
                </td>
                <td class="editable-cell" onclick="editField(${item.id}, 'quantity', ${item.quantity})">
                    ${item.quantity}
                </td>
                <td class="editable-cell" onclick="editField(${item.id}, 'unit', '${escapeHtml(item.unit)}')">
                    ${escapeHtml(item.unit)}
                </td>
                <td class="editable-cell" onclick="editField(${item.id}, 'coefficient', ${item.coefficient})">
                    ${item.coefficient}
                </td>
                <td class="editable-cell" onclick="editField(${item.id}, 'unit_price', ${item.unit_price})">
                    ${item.unit_price.toLocaleString()}
                </td>
                <td class="total-cell">
                    ${(item.total_price || 0).toLocaleString()} ₽
                </td>
                <td>
                    <button class="btn-icon" onclick="deleteItem(${item.id})" title="Удалить">✕</button>
                </td>
            </tr>
        `;
    });
    
    tbody.innerHTML = html;
    tfoot.style.display = 'table-row-group';
    document.getElementById('grandTotal').innerHTML = `${data.summary.grandTotal.toLocaleString()} ₽`;
}

function updateTotals(summary) {
    document.getElementById('totalItemsCount').textContent = summary.totalItems;
    document.getElementById('totalSumCount').textContent = summary.grandTotal.toLocaleString();
}

// ============ Добавление позиции ============
function showAddItemDialog() {
    document.getElementById('itemPosition').value = '';
    document.getElementById('itemCode').value = '';
    document.getElementById('itemWorkName').value = '';
    document.getElementById('itemQuantity').value = '1';
    document.getElementById('itemUnit').value = 'шт';
    document.getElementById('itemCoefficient').value = '1';
    document.getElementById('itemUnitPrice').value = '0';
    
    calculateAndDisplayTotal();
    
    document.getElementById('itemQuantity').oninput = calculateAndDisplayTotal;
    document.getElementById('itemCoefficient').oninput = calculateAndDisplayTotal;
    document.getElementById('itemUnitPrice').oninput = calculateAndDisplayTotal;
    
    document.getElementById('modalItem').style.display = 'flex';
}

function calculateAndDisplayTotal() {
    const quantity = parseFloat(document.getElementById('itemQuantity').value) || 0;
    const coefficient = parseFloat(document.getElementById('itemCoefficient').value) || 0;
    const unitPrice = parseFloat(document.getElementById('itemUnitPrice').value) || 0;
    const total = quantity * coefficient * unitPrice;
    document.getElementById('itemTotalDisplay').value = total.toLocaleString() + ' ₽';
}

async function createItem() {
    const workName = document.getElementById('itemWorkName').value.trim();
    if (!workName) {
        alert('Введите наименование работы');
        return;
    }
    
    const item = {
        project_id: currentProjectId,
        position_number: document.getElementById('itemPosition').value || null,
        code: document.getElementById('itemCode').value,
        work_name: workName,
        quantity: parseFloat(document.getElementById('itemQuantity').value) || 1,
        unit: document.getElementById('itemUnit').value,
        coefficient: parseFloat(document.getElementById('itemCoefficient').value) || 1,
        unit_price: parseFloat(document.getElementById('itemUnitPrice').value) || 0
    };
    
    try {
        const response = await fetch(`${API_URL}/ks2-items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item)
        });
        
        const result = await response.json();
        
        if (result.success) {
            closeItemModal();
            await loadKS2Items();
        } else {
            alert('Ошибка: ' + result.message);
        }
    } catch (error) {
        alert('Ошибка: ' + error.message);
    }
}

function closeItemModal() {
    document.getElementById('modalItem').style.display = 'none';
}

// ============ Редактирование ============
function editField(id, field, currentValue) {
    editingItemId = id;
    editingField = field;
    
    const labels = {
        'position_number': '№ п/п',
        'code': 'Шифр расценки',
        'work_name': 'Наименование работы',
        'quantity': 'Объем',
        'unit': 'Единица измерения',
        'coefficient': 'Коэффициент',
        'unit_price': 'Цена за единицу'
    };
    
    document.getElementById('editModalTitle').textContent = `Редактировать: ${labels[field]}`;
    document.getElementById('editLabel').textContent = labels[field];
    document.getElementById('editValue').value = currentValue;
    document.getElementById('modalEdit').style.display = 'flex';
}

async function saveEdit() {
    const newValue = document.getElementById('editValue').value;
    
    try {
        await fetch(`${API_URL}/ks2-items/${editingItemId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ field: editingField, value: newValue })
        });
        
        closeEditModal();
        await loadKS2Items();
    } catch (error) {
        alert('Ошибка: ' + error.message);
    }
}

function closeEditModal() {
    document.getElementById('modalEdit').style.display = 'none';
    editingItemId = null;
    editingField = null;
}

// ============ Удаление ============
async function deleteItem(id) {
    if (!confirm('Удалить позицию из сметы?')) return;
    
    try {
        await fetch(`${API_URL}/ks2-items/${id}`, { method: 'DELETE' });
        await loadKS2Items();
    } catch (error) {
        alert('Ошибка: ' + error.message);
    }
}

// ============ Импорт ============
function showImportDialog() {
    document.getElementById('modalImport').style.display = 'flex';
    document.getElementById('previewContainer').style.display = 'none';
    document.getElementById('importBtn').disabled = true;
    document.getElementById('excelFile').value = '';
    previewData = null;
}

function closeImportModal() {
    document.getElementById('modalImport').style.display = 'none';
}

async function previewExcel() {
    const fileInput = document.getElementById('excelFile');
    const file = fileInput.files[0];
    
    if (!file) {
        alert('Выберите файл Excel');
        return;
    }
    
    const formData = new FormData();
    formData.append('file', file);
    
    const previewDiv = document.getElementById('previewTable');
    previewDiv.innerHTML = '<div class="loading">⏳ Анализ файла...</div>';
    document.getElementById('previewContainer').style.display = 'block';
    
    try {
        const response = await fetch(`${API_URL}/ks2/preview`, {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (result.success) {
            previewData = result.data;
            
            const previewHtml = `
                <div class="preview-stats">
                    <div class="stat">
                        <span class="stat-label">📊 Найдено позиций:</span>
                        <span class="stat-value">${result.data.total}</span>
                    </div>
                    <div class="stat">
                        <span class="stat-label">💰 Общая сумма:</span>
                        <span class="stat-value">${result.data.summary.totalSum.toLocaleString()} ₽</span>
                    </div>
                </div>
                <div class="preview-table-container">
                    <table class="preview-table">
                        <thead>
                            <tr>
                                <th>№</th>
                                <th>Шифр</th>
                                <th>Наименование</th>
                                <th>Объем</th>
                                <th>Ед.</th>
                                <th>Цена</th>
                                <th>Сумма</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${result.data.preview.map(item => `
                                <tr>
                                    <td>${item.position_number || '-'}</td>
                                    <td>${escapeHtml(item.code || '-')}</td>
                                    <td>${escapeHtml(item.work_name.substring(0, 50))}${item.work_name.length > 50 ? '...' : ''}</td>
                                    <td>${item.quantity}</td>
                                    <td>${item.unit}</td>
                                    <td>${item.unit_price.toLocaleString()}</td>
                                    <td>${item.total_price.toLocaleString()} ₽</td>
                                </tr>
                            `).join('')}
                            ${result.data.total > 10 ? '<tr><td colspan="7" class="more-rows">... и еще ' + (result.data.total - 10) + ' позиций</td></tr>' : ''}
                        </tbody>
                    </table>
                </div>
            `;
            
            previewDiv.innerHTML = previewHtml;
            document.getElementById('importBtn').disabled = false;
        } else {
            previewDiv.innerHTML = `<div class="error">❌ ${result.message}</div>`;
        }
    } catch (error) {
        previewDiv.innerHTML = `<div class="error">❌ Ошибка: ${error.message}</div>`;
    }
}

async function importExcel() {
    if (!previewData) {
        alert('Сначала выберите файл и дождитесь предпросмотра');
        return;
    }
    
    if (!confirm(`Импортировать ${previewData.total} позиций на сумму ${previewData.summary.totalSum.toLocaleString()} ₽?`)) {
        return;
    }
    
    const fileInput = document.getElementById('excelFile');
    const file = fileInput.files[0];
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('projectId', currentProjectId);
    
    const importBtn = document.getElementById('importBtn');
    importBtn.disabled = true;
    importBtn.textContent = '⏳ Импортируется...';
    
    try {
        const response = await fetch(`${API_URL}/ks2/import`, {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert(`✅ Импорт завершен!\nИмпортировано: ${result.imported} из ${result.total} позиций`);
            closeImportModal();
            await loadKS2Items();
        } else {
            alert(`❌ Ошибка: ${result.message}`);
        }
    } catch (error) {
        alert(`❌ Ошибка: ${error.message}`);
    } finally {
        importBtn.disabled = false;
        importBtn.textContent = '✅ Импортировать';
    }
}

// ============ Экспорт ============
function exportToExcel() {
    if (!currentProjectId) return;
    window.open(`${API_URL}/projects/${currentProjectId}/export`, '_blank');
}

// ============ Вспомогательные ============
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Закрытие модалок при клике на фон
document.getElementById('modalProject').addEventListener('click', function(e) {
    if (e.target === this) closeProjectModal();
});
document.getElementById('modalItem').addEventListener('click', function(e) {
    if (e.target === this) closeItemModal();
});
document.getElementById('modalImport').addEventListener('click', function(e) {
    if (e.target === this) closeImportModal();
});
document.getElementById('modalEdit').addEventListener('click', function(e) {
    if (e.target === this) closeEditModal();
});

// Загрузка проектов при старте
loadProjects();