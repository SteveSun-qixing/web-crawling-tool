// 后台脚本 - 处理消息和存储
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'saveButtonData') {
    // 保存按钮数据到存储
    chrome.storage.local.get(['buttonRecords'], (result) => {
      const records = result.buttonRecords || [];
      records.push({
        text: request.text,
        url: request.url,
        timestamp: new Date().toISOString(),
        pageTitle: request.pageTitle
      });
      
      chrome.storage.local.set({ buttonRecords: records }, () => {
        sendResponse({ success: true, count: records.length });
      });
    });
    return true; // 保持消息通道开放
  }
  
  if (request.action === 'startNewSession') {
    // 开始新的记录会话，清空之前的记录
    chrome.storage.local.set({ buttonRecords: [] }, () => {
      sendResponse({ success: true, message: 'New session started' });
    });
    return true;
  }
  
  if (request.action === 'getButtonRecords') {
    chrome.storage.local.get(['buttonRecords'], (result) => {
      sendResponse({ records: result.buttonRecords || [] });
    });
    return true;
  }
  
  if (request.action === 'clearRecords') {
    chrome.storage.local.set({ buttonRecords: [] }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (request.action === 'exportMarkdown') {
    chrome.storage.local.get(['buttonRecords'], (result) => {
      const records = result.buttonRecords || [];
      let markdown = '';
      
      records.forEach((record, index) => {
        // 按钮名称和链接用单个换行分隔（不产生空行）
        markdown += `${record.text}\n${record.url}`;
        
        // 在每两个记录之间添加空行和分割线（除了最后一个）
        if (index < records.length - 1) {
          markdown += `\n\n---\n\n`;
        }
      });
      
      sendResponse({ markdown: markdown });
    });
    return true;
  }
  
  // 填写模式相关消息处理
  if (request.action === 'updateFillIndex') {
    // 转发消息给侧边栏（如果需要的话）
    sendResponse({ success: true });
    return true;
  }
  
  if (request.action === 'openSidePanel') {
    // 打开侧边栏
    if (chrome.sidePanel && chrome.sidePanel.open) {
      chrome.sidePanel.open({ tabId: request.tabId || sender.tab?.id })
        .then(() => {
          sendResponse({ success: true });
        })
        .catch((error) => {
          console.error('Failed to open side panel:', error);
          sendResponse({ success: false, error: error.message });
        });
    } else {
      sendResponse({ success: false, error: 'Side panel API not available' });
    }
    return true;
  }
});

// 处理扩展图标点击事件 - 直接打开侧边栏
chrome.action.onClicked.addListener((tab) => {
  console.log('Extension icon clicked, tab ID:', tab.id);
  
  // 直接尝试打开侧边栏，因为我们已经在全局和标签页级别启用了它
  if (chrome.sidePanel && chrome.sidePanel.open) {
    chrome.sidePanel.open({ tabId: tab.id })
      .then(() => {
        console.log('Side panel opened successfully');
      })
      .catch((error) => {
        console.error('Failed to open side panel:', error);
        // 如果失败，可能是因为侧边栏未启用，尝试启用后再打开
        if (chrome.sidePanel.setOptions) {
          chrome.sidePanel.setOptions({
            tabId: tab.id,
            enabled: true,
            path: 'sidepanel.html'
          }).then(() => {
            // 立即再次尝试打开
            return chrome.sidePanel.open({ tabId: tab.id });
          }).then(() => {
            console.log('Side panel opened after enabling');
          }).catch((retryError) => {
            console.error('Still failed to open side panel:', retryError);
          });
        }
      });
  } else {
    console.error('Side panel API not available');
  }
});

// 安装时初始化存储
chrome.runtime.onInstalled.addListener(async () => {
  console.log('Extension installed/updated');
  
  // 让扩展侧边栏在所有标签页可用
  try {
    if (chrome.sidePanel && chrome.sidePanel.setOptions) {
      console.log('Setting global side panel options');
      await chrome.sidePanel.setOptions({ 
        enabled: true,
        path: 'sidepanel.html'
      });
      console.log('Global side panel options set successfully');
    }
  } catch (error) {
    console.error('Failed to set global side panel options:', error);
  }
  
  // 初始化存储
  chrome.storage.local.set({ buttonRecords: [] });
  console.log('Extension initialization complete');
});

// 当标签页更新或激活时，确保侧边栏可用
if (chrome.tabs && chrome.sidePanel && chrome.sidePanel.setOptions) {
  chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
    if (changeInfo.status === 'complete') {
      try {
        await chrome.sidePanel.setOptions({ 
          tabId, 
          enabled: true,
          path: 'sidepanel.html'
        });
        console.log('Side panel enabled for tab:', tabId);
      } catch (error) {
        // 静默处理错误，避免控制台噪音
        if (error.message && !error.message.includes('No tab with id')) {
          console.error('Failed to enable side panel for tab:', tabId, error);
        }
      }
    }
  });

  chrome.tabs.onActivated.addListener(async (activeInfo) => {
    try {
      await chrome.sidePanel.setOptions({ 
        tabId: activeInfo.tabId, 
        enabled: true,
        path: 'sidepanel.html'
      });
      console.log('Side panel enabled for active tab:', activeInfo.tabId);
    } catch (error) {
      // 静默处理错误，避免控制台噪音
      if (error.message && !error.message.includes('No tab with id')) {
        console.error('Failed to enable side panel for active tab:', activeInfo.tabId, error);
      }
    }
  });
}