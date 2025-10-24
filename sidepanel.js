// 侧边栏脚本
document.addEventListener('DOMContentLoaded', function() {
    // DOM元素
    const toggleBtn = document.getElementById('toggle-recording');
    const clearBtn = document.getElementById('clear-records');
    const exportBtn = document.getElementById('export-markdown');
    const refreshBtn = document.getElementById('refresh-list');
    const togglePreviewBtn = document.getElementById('toggle-preview');
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const recordCount = document.getElementById('record-count');
    const recordsList = document.getElementById('records-list');
    const previewContent = document.getElementById('preview-content');
    
    // 填写模式DOM元素
    const toggleFillModeBtn = document.getElementById('toggle-fill-mode');
    const autoFillAllBtn = document.getElementById('auto-fill-all');
    const fillModeIndicator = document.getElementById('fill-mode-indicator');
    const fillModeText = document.getElementById('fill-mode-text');
    const shortcutKeySelect = document.getElementById('shortcut-key');
    const currentFillIndex = document.getElementById('current-fill-index');
    const totalFillCount = document.getElementById('total-fill-count');
    const resetFillPositionBtn = document.getElementById('reset-fill-position');
    const recordShortcutBtn = document.getElementById('record-shortcut');
    const shortcutDisplayText = document.getElementById('shortcut-display-text');
    
    let isRecording = false;
    let records = [];
    let showPreview = true;
    
    // 填写模式变量
    let isFillMode = false;
    let currentFillIndexValue = 0;
    let selectedShortcutKey = 'F2';
    let isRecordingShortcut = false;
    let customShortcut = '';
    
    // 初始化
    init();
    
    // 初始化函数
    function init() {
        loadRecords();
        loadFillModeSettings();
        updateUI();
        setupEventListeners();
        startAutoRefresh();
    }
    
    // 设置事件监听器
    function setupEventListeners() {
        toggleBtn.addEventListener('click', toggleRecording);
        clearBtn.addEventListener('click', clearRecords);
        exportBtn.addEventListener('click', exportMarkdown);
        refreshBtn.addEventListener('click', refreshList);
        togglePreviewBtn.addEventListener('click', togglePreview);
        
        // 填写模式事件监听器
        toggleFillModeBtn.addEventListener('click', toggleFillMode);
        autoFillAllBtn.addEventListener('click', autoFillAll);
        shortcutKeySelect.addEventListener('change', updateShortcutKey);
        resetFillPositionBtn.addEventListener('click', resetFillPosition);
        recordShortcutBtn.addEventListener('click', startRecordingShortcut);
        
        // 快捷键录制监听（使用捕获阶段，优先级更高）
        document.addEventListener('keydown', handleShortcutRecording, true);
    }
    
    // 开始自动刷新
    function startAutoRefresh() {
        // 每3秒刷新一次记录
        setInterval(() => {
            loadRecords();
        }, 3000);
    }
    
  // 切换录制状态
  function toggleRecording() {
    isRecording = !isRecording;
    
    // 向当前标签页发送消息
    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {
          action: 'toggleRecording',
          enabled: isRecording
        });
      }
    });
    
    updateRecordingUI();
    
    if (isRecording) {
      showNotification('🆕 开始新的记录会话');
      // 立即刷新显示，清空之前的记录列表
      setTimeout(() => {
        loadRecords();
      }, 500);
    } else {
      showNotification('📝 记录已停止');
    }
  }
    
    // 更新录制状态UI
    function updateRecordingUI() {
        const btnText = document.getElementById('recording-btn-text');
        
        if (isRecording) {
            btnText.textContent = '停止记录';
            toggleBtn.className = 'btn btn-secondary';
            statusIndicator.classList.add('recording');
            statusText.textContent = '正在记录';
        } else {
            btnText.textContent = '开始记录';
            toggleBtn.className = 'btn btn-primary';
            statusIndicator.classList.remove('recording');
            statusText.textContent = '未开始记录';
        }
    }
    
    // 加载记录
    function loadRecords() {
        chrome.runtime.sendMessage({action: 'getButtonRecords'}, function(response) {
            if (response && response.records) {
                records = response.records;
                updateRecordCount();
                updateRecordsList();
                updatePreview();
            }
        });
    }
    
    // 更新记录数量
    function updateRecordCount() {
        recordCount.textContent = records.length;
    }
    
    // 更新记录列表
    function updateRecordsList() {
        if (records.length === 0) {
            recordsList.innerHTML = '<div class="empty-state">暂无记录</div>';
            return;
        }
        
        recordsList.innerHTML = '';
        records.forEach((record, index) => {
            const recordItem = createRecordItem(record, index);
            recordsList.appendChild(recordItem);
        });
    }
    
    // 创建记录项
    function createRecordItem(record, index) {
        const item = document.createElement('div');
        item.className = 'record-item';
        
        const date = new Date(record.timestamp);
        const timeString = date.toLocaleString('zh-CN');
        
        item.innerHTML = `
            <div class="record-title">${escapeHtml(record.text)}</div>
            <div class="record-url">${escapeHtml(record.url)}</div>
            <div class="record-time">${timeString}</div>
            <div class="record-page">页面: ${escapeHtml(record.pageTitle)}</div>
        `;
        
        return item;
    }
    
     // 更新预览
     function updatePreview() {
         if (!showPreview) return;
         
         if (records.length === 0) {
             previewContent.textContent = '暂无记录';
             return;
         }
         
         let previewText = '';
         records.forEach((record, index) => {
             // 按钮名称和链接用单个换行分隔（不产生空行）
             previewText += `${record.text}\n${record.url}`;
             
             // 在每两个记录之间添加空行和分割线（除了最后一个）
             if (index < records.length - 1) {
                 previewText += `\n\n---\n\n`;
             }
         });
         
         previewContent.textContent = previewText;
     }
    
    // 切换预览显示
    function togglePreview() {
        showPreview = !showPreview;
        
        if (showPreview) {
            previewContent.classList.remove('hidden');
            togglePreviewBtn.textContent = '隐藏预览';
            updatePreview();
        } else {
            previewContent.classList.add('hidden');
            togglePreviewBtn.textContent = '显示预览';
        }
    }
    
    // 清空记录
    function clearRecords() {
        if (confirm('确定要清空所有记录吗？')) {
            chrome.runtime.sendMessage({action: 'clearRecords'}, function(response) {
                if (response && response.success) {
                    records = [];
                    updateRecordCount();
                    updateRecordsList();
                    updatePreview();
                    showNotification('记录已清空');
                }
            });
        }
    }
    
    // 导出Markdown
    function exportMarkdown() {
        if (records.length === 0) {
            showNotification('没有记录可以导出', 'warning');
            return;
        }
        
        chrome.runtime.sendMessage({action: 'exportMarkdown'}, function(response) {
            if (response && response.markdown) {
                downloadMarkdown(response.markdown);
                showNotification('Markdown文件已导出');
            }
        });
    }
    
    // 下载Markdown文件
    function downloadMarkdown(content) {
        const blob = new Blob([content], {type: 'text/markdown'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `按钮记录_${new Date().toISOString().slice(0, 10)}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
    
    // 刷新列表
    function refreshList() {
        loadRecords();
        showNotification('列表已刷新');
    }
    
    // 更新UI
    function updateUI() {
        updateRecordingUI();
        updateFillModeUI();
        updateRecordCount();
        updateRecordsList();
        updatePreview();
    }
    
    // 显示通知
    function showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: ${type === 'warning' ? '#f39c12' : '#27ae60'};
            color: white;
            padding: 10px 15px;
            border-radius: 5px;
            font-size: 12px;
            z-index: 1000;
            font-family: Arial, sans-serif;
            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
            max-width: 250px;
            text-align: center;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 2000);
    }
    
    // HTML转义
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    // ===== 填写模式相关函数 =====
    
    // 加载填写模式设置
    function loadFillModeSettings() {
        chrome.storage.local.get(['fillModeSettings'], (result) => {
            console.log('加载设置:', result);
            const settings = result.fillModeSettings || {};
            selectedShortcutKey = settings.shortcutKey || 'F2';
            customShortcut = settings.customShortcut || '';
            
            console.log('加载的快捷键:', selectedShortcutKey, '自定义快捷键:', customShortcut);
            
            // 每次加载时都重置位置为0
            currentFillIndexValue = 0;
            
            // 更新UI
            shortcutKeySelect.value = selectedShortcutKey;
            updateShortcutDisplay();
            updateFillModeUI();
        });
    }
    
    // 保存填写模式设置
    function saveFillModeSettings() {
        const settings = {
            shortcutKey: selectedShortcutKey,
            customShortcut: customShortcut,
            currentIndex: currentFillIndexValue
        };
        console.log('保存设置:', settings);
        chrome.storage.local.set({ fillModeSettings: settings }, () => {
            console.log('设置已保存');
            if (chrome.runtime.lastError) {
                console.error('保存设置失败:', chrome.runtime.lastError);
            }
        });
    }
    
    // 切换填写模式
    function toggleFillMode() {
        if (records.length === 0) {
            showNotification('请先记录一些按钮数据再启动填写模式', 'warning');
            return;
        }
        
        isFillMode = !isFillMode;
        
        // 每次启动填写模式时都从头开始
        if (isFillMode) {
            currentFillIndexValue = 0;
        }
        
        // 获取实际使用的快捷键
        const actualShortcutKey = selectedShortcutKey === 'custom' ? customShortcut : selectedShortcutKey;
        
        // 向当前标签页发送消息
        chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
            if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    action: 'toggleFillMode',
                    enabled: isFillMode,
                    shortcutKey: actualShortcutKey,
                    records: records,
                    currentIndex: currentFillIndexValue
                });
            }
        });
        
        updateFillModeUI();
        
        if (isFillMode) {
            showNotification(`🟡 填写模式已启动，快捷键：${actualShortcutKey}`);
        } else {
            showNotification('填写模式已停止', 'info');
        }
    }
    
    // 更新填写模式UI
    function updateFillModeUI() {
        const btnText = document.getElementById('fill-mode-btn-text');
        
        if (isFillMode) {
            btnText.textContent = '停止填写模式';
            toggleFillModeBtn.className = 'btn btn-warning active';
            fillModeIndicator.classList.add('fill-active');
            fillModeText.textContent = '填写模式启动';
        } else {
            btnText.textContent = '启动填写模式';
            toggleFillModeBtn.className = 'btn btn-warning';
            fillModeIndicator.classList.remove('fill-active');
            fillModeText.textContent = '未启动';
        }
        
        // 更新位置显示
        currentFillIndex.textContent = currentFillIndexValue;
        totalFillCount.textContent = records.length;
    }
    
    // 更新快捷键
    function updateShortcutKey() {
        console.log('更新快捷键:', shortcutKeySelect.value);
        selectedShortcutKey = shortcutKeySelect.value;
        
        if (selectedShortcutKey === 'custom' && !customShortcut) {
            showNotification('请点击"录制快捷键"按钮设置自定义快捷键', 'warning');
        }
        
        updateShortcutDisplay();
        saveFillModeSettings();
        
        // 获取实际使用的快捷键
        const actualShortcutKey = selectedShortcutKey === 'custom' ? customShortcut : selectedShortcutKey;
        
        if (actualShortcutKey) {
            // 如果填写模式正在运行，需要更新content script的快捷键
            if (isFillMode) {
                chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                    if (tabs[0]) {
                        chrome.tabs.sendMessage(tabs[0].id, {
                            action: 'updateShortcutKey',
                            shortcutKey: actualShortcutKey
                        });
                    }
                });
            }
            
            showNotification(`快捷键已更新为：${actualShortcutKey}`, 'success');
        }
    }
    
    // 更新快捷键显示
    function updateShortcutDisplay() {
        const displayKey = selectedShortcutKey === 'custom' ? 
                          (customShortcut || '未设置') : 
                          selectedShortcutKey;
        shortcutDisplayText.textContent = displayKey;
    }
    
    // 重置填写位置
    function resetFillPosition() {
        currentFillIndexValue = 0;
        saveFillModeSettings();
        updateFillModeUI();
        
        // 通知content script重置位置
        if (isFillMode) {
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                if (tabs[0]) {
                    chrome.tabs.sendMessage(tabs[0].id, {
                        action: 'resetFillPosition'
                    });
                }
            });
        }
        
        showNotification('填写位置已重置');
    }
    
    // 一键填写所有内容
    function autoFillAll() {
        if (records.length === 0) {
            showNotification('请先记录一些按钮数据', 'warning');
            return;
        }
        
        // 自动启动填写模式（如果还未启动）
        if (!isFillMode) {
            isFillMode = true;
            currentFillIndexValue = 0;
            
            const actualShortcutKey = selectedShortcutKey === 'custom' ? customShortcut : selectedShortcutKey;
            
            // 向当前标签页发送启动填写模式的消息
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                if (tabs[0]) {
                    chrome.tabs.sendMessage(tabs[0].id, {
                        action: 'toggleFillMode',
                        enabled: true,
                        shortcutKey: actualShortcutKey,
                        records: records,
                        currentIndex: currentFillIndexValue
                    }, function() {
                        // 填写模式启动后，开始自动填写
                        startAutoFilling(tabs[0].id);
                    });
                }
            });
            
            updateFillModeUI();
        } else {
            // 如果已经启动填写模式，直接开始自动填写
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                if (tabs[0]) {
                    startAutoFilling(tabs[0].id);
                }
            });
        }
    }
    
    // 开始自动填写流程
    function startAutoFilling(tabId) {
        showNotification('🚀 开始自动填写所有内容...', 'info');
        
        // 向content script发送自动填写所有内容的消息
        chrome.tabs.sendMessage(tabId, {
            action: 'autoFillAll',
            records: records,
            startIndex: currentFillIndexValue
        }, function(response) {
            if (chrome.runtime.lastError) {
                showNotification('自动填写失败，请刷新页面后重试', 'warning');
                console.error('自动填写错误:', chrome.runtime.lastError);
            } else if (response && response.success) {
                showNotification(`✅ 自动填写完成，共填写 ${response.filledCount} 个输入框`, 'success');
            }
        });
    }
    
    // 将物理按键代码转换为用户友好的键名
    function getPhysicalKeyName(code, fallbackKey) {
        // 字母键: KeyA -> A
        if (code.startsWith('Key')) {
            return code.substring(3).toUpperCase();
        }
        
        // 数字键: Digit1 -> 1
        if (code.startsWith('Digit')) {
            return code.substring(5);
        }
        
        // 功能键: F1-F12 保持不变
        if (code.match(/^F\d+$/)) {
            return code;
        }
        
        // 特殊键映射
        const specialKeys = {
            'Space': 'Space',
            'Enter': 'Enter',
            'Tab': 'Tab',
            'Escape': 'Esc',
            'Backspace': 'Backspace',
            'Delete': 'Delete',
            'Insert': 'Insert',
            'Home': 'Home',
            'End': 'End',
            'PageUp': 'PageUp',
            'PageDown': 'PageDown',
            'ArrowUp': '↑',
            'ArrowDown': '↓',
            'ArrowLeft': '←',
            'ArrowRight': '→',
            'Semicolon': ';',
            'Equal': '=',
            'Comma': ',',
            'Minus': '-',
            'Period': '.',
            'Slash': '/',
            'Backquote': '`',
            'BracketLeft': '[',
            'Backslash': '\\',
            'BracketRight': ']',
            'Quote': '\'',
            'Numpad0': '0',
            'Numpad1': '1',
            'Numpad2': '2',
            'Numpad3': '3',
            'Numpad4': '4',
            'Numpad5': '5',
            'Numpad6': '6',
            'Numpad7': '7',
            'Numpad8': '8',
            'Numpad9': '9',
            'NumpadAdd': '+',
            'NumpadSubtract': '-',
            'NumpadMultiply': '*',
            'NumpadDivide': '/',
            'NumpadDecimal': '.',
            'NumpadEnter': 'Enter'
        };
        
        // 如果找到特殊键映射，使用它
        if (specialKeys[code]) {
            return specialKeys[code];
        }
        
        // 如果没有找到映射，回退使用event.key，但清理一下格式
        let cleanKey = fallbackKey;
        if (cleanKey.length === 1) {
            cleanKey = cleanKey.toUpperCase();
        }
        
        console.log('未知按键代码:', code, '使用fallback:', cleanKey);
        return cleanKey;
    }
    
    
    // 开始录制快捷键
    function startRecordingShortcut() {
        if (isRecordingShortcut) {
            stopRecordingShortcut();
            return;
        }
        
        console.log('开始录制快捷键');
        isRecordingShortcut = true;
        recordShortcutBtn.textContent = '按任意键...';
        recordShortcutBtn.classList.add('recording-shortcut');
        
        // 聚焦到按钮以确保键盘事件能被捕获
        recordShortcutBtn.focus();
        
        showNotification('请按下要设置的快捷键组合', 'info');
        
        // 3秒后自动停止录制
        setTimeout(() => {
            if (isRecordingShortcut) {
                stopRecordingShortcut();
                showNotification('录制超时，请重新开始', 'warning');
            }
        }, 3000);
    }
    
    // 停止录制快捷键
    function stopRecordingShortcut() {
        isRecordingShortcut = false;
        recordShortcutBtn.textContent = '录制快捷键';
        recordShortcutBtn.classList.remove('recording-shortcut');
    }
    
    // 处理快捷键录制
    function handleShortcutRecording(event) {
        if (!isRecordingShortcut) return;
        
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        
        // 忽略单独的修饰键
        const modifierKeys = ['Control', 'Shift', 'Alt', 'Meta', 'ControlLeft', 'ControlRight', 
                             'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
        const modifierCodes = ['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 
                              'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
        
        if (modifierKeys.includes(event.key) || modifierCodes.includes(event.code)) {
            console.log('忽略修饰键:', event.key, event.code);
            return;
        }
        
        console.log('录制快捷键:', event.key, 'code:', event.code, 'Ctrl:', event.ctrlKey, 'Alt:', event.altKey, 'Shift:', event.shiftKey, 'Meta:', event.metaKey);
        
        // 构建快捷键字符串，兼容Mac和PC
        const parts = [];
        
        // 检测操作系统并使用相应的修饰键名称
        const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
        
        if (event.ctrlKey) parts.push('Ctrl');
        if (event.altKey) parts.push(isMac ? 'Option' : 'Alt');
        if (event.shiftKey) parts.push('Shift');
        if (event.metaKey) parts.push(isMac ? 'Cmd' : 'Win');
        
        // 使用event.code来获取物理按键，避免修饰键影响字符输出
        let keyName = getPhysicalKeyName(event.code, event.key);
        parts.push(keyName);
        
        const shortcutString = parts.join('+');
        console.log('生成的快捷键字符串:', shortcutString);
        
        // 保存自定义快捷键
        customShortcut = shortcutString;
        selectedShortcutKey = 'custom'; // 自动切换到自定义模式
        
        stopRecordingShortcut();
        
        // 立即保存设置并更新UI
        setTimeout(() => {
            shortcutKeySelect.value = 'custom';
            updateShortcutDisplay();
            saveFillModeSettings();
            showNotification(`自定义快捷键设置为：${shortcutString}`, 'success');
            
            // 如果填写模式正在运行，更新快捷键
            if (isFillMode) {
                chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                    if (tabs[0]) {
                        chrome.tabs.sendMessage(tabs[0].id, {
                            action: 'updateShortcutKey',
                            shortcutKey: shortcutString
                        });
                    }
                });
            }
        }, 100);
        
        return false;
    }
    
    // 监听来自content script的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'updateFillIndex') {
            currentFillIndexValue = request.index;
            saveFillModeSettings();
            updateFillModeUI();
            
            // 检查是否填写完成，如果是则自动停止填写模式
            if (currentFillIndexValue >= records.length && isFillMode) {
                // 自动停止填写模式
                isFillMode = false;
                updateFillModeUI();
                
                // 通知content script停止填写模式
                chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                    if (tabs[0]) {
                        chrome.tabs.sendMessage(tabs[0].id, {
                            action: 'toggleFillMode',
                            enabled: false
                        });
                    }
                });
                
                showNotification('🎉 填写已完成，填写模式已自动停止', 'success');
            }
            
            sendResponse({ success: true });
        }
        return true;
    });
});