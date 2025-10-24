// 弹出窗口脚本
document.addEventListener('DOMContentLoaded', function() {
    // DOM元素
    const toggleBtn = document.getElementById('toggle-recording');
    const openSidebarBtn = document.getElementById('open-sidebar');
    const exportBtn = document.getElementById('export-markdown');
    const clearBtn = document.getElementById('clear-records');
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const recordCount = document.getElementById('record-count');
    
    let isRecording = false;
    let records = [];
    
    // 初始化
    init();
    
    // 初始化函数
    function init() {
        loadRecords();
        setupEventListeners();
        updateUI();
    }
    
    // 设置事件监听器
    function setupEventListeners() {
        toggleBtn.addEventListener('click', toggleRecording);
        openSidebarBtn.addEventListener('click', openSidebar);
        exportBtn.addEventListener('click', exportMarkdown);
        clearBtn.addEventListener('click', clearRecords);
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
        }, function(response) {
          if (chrome.runtime.lastError) {
            showNotification('无法与页面通信，请刷新页面', 'error');
          }
        });
      }
    });
    
    updateRecordingUI();
    
    if (isRecording) {
      showNotification('🆕 开始新的记录会话');
      // 刷新记录计数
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
    
    // 打开侧边栏
    function openSidebar() {
        // 优先使用侧边栏API并针对当前活动标签页打开
        chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
            const tab = tabs && tabs[0];
            if (chrome.sidePanel && chrome.sidePanel.open && tab) {
                chrome.sidePanel.open({ tabId: tab.id });
                window.close(); // 关闭弹出窗口
            } else {
                // 兼容性回退：打开扩展页面
                const url = chrome.runtime.getURL('sidepanel.html');
                window.open(url, '_blank');
            }
        });
    }
    
    // 加载记录
    function loadRecords() {
        chrome.runtime.sendMessage({action: 'getButtonRecords'}, function(response) {
            if (response && response.records) {
                records = response.records;
                updateRecordCount();
            }
        });
    }
    
    // 更新记录数量
    function updateRecordCount() {
        recordCount.textContent = records.length;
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
    
    // 清空记录
    function clearRecords() {
        if (confirm('确定要清空所有记录吗？')) {
            chrome.runtime.sendMessage({action: 'clearRecords'}, function(response) {
                if (response && response.success) {
                    records = [];
                    updateRecordCount();
                    showNotification('记录已清空');
                }
            });
        }
    }
    
    // 更新UI
    function updateUI() {
        updateRecordingUI();
        updateRecordCount();
    }
    
    // 显示通知
    function showNotification(message, type = 'info') {
        // 移除现有通知
        const existingNotification = document.querySelector('.notification');
        if (existingNotification) {
            existingNotification.remove();
        }
        
        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.style.background = type === 'error' ? '#e74c3c' : 
                                      type === 'warning' ? '#f39c12' : '#27ae60';
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 2000);
    }
});