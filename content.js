// 内容脚本 - 监听按钮点击
(function() {
  'use strict';
  
  let isRecording = false;
  let globalEventBlocker = null; // 全局事件拦截器
  
  // 填写模式相关变量
  let isFillMode = false;
  let fillRecords = [];
  let currentFillIndex = 0;
  let fillShortcutKey = 'F2';
  
  // 监听来自popup或sidebar的消息
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'toggleRecording') {
      isRecording = request.enabled;
      
      if (isRecording) {
        // 开始记录时，清空之前的所有记录
        clearRecordedMarks();
        
        // 启动全局事件拦截
        enableGlobalEventBlocker();
        
        // 向后台发送清空存储记录的消息
        chrome.runtime.sendMessage({ action: 'startNewSession' }, (response) => {
          if (response && response.success) {
            showNotification('🆕 开始新的记录会话，之前的记录已清空', 'info');
          }
        });
      } else {
        // 停止记录时，清除页面上的已记录标记
        clearRecordedMarks();
        
        // 禁用全局事件拦截
        disableGlobalEventBlocker();
        
        showNotification('📝 记录已停止', 'info');
      }
      
      updateRecordingStatus();
      sendResponse({ success: true, recording: isRecording });
    }
    
    if (request.action === 'getRecordingStatus') {
      sendResponse({ recording: isRecording });
    }
    
    // 填写模式相关消息处理
    if (request.action === 'toggleFillMode') {
      isFillMode = request.enabled;
      fillRecords = request.records || [];
      currentFillIndex = request.currentIndex || 0;
      fillShortcutKey = request.shortcutKey || 'F2';
      
      if (isFillMode) {
        showFillModeIndicator();
      } else {
        hideFillModeIndicator();
      }
      
      sendResponse({ success: true, fillMode: isFillMode });
    }
    
    if (request.action === 'updateShortcutKey') {
      fillShortcutKey = request.shortcutKey;
      sendResponse({ success: true });
    }
    
    if (request.action === 'resetFillPosition') {
      currentFillIndex = 0;
      sendResponse({ success: true });
    }
    
    if (request.action === 'autoFillAll') {
      // 自动填写所有内容
      fillRecords = request.records || [];
      currentFillIndex = request.startIndex || 0;
      
      // 异步执行自动填写
      performAutoFillAll().then((result) => {
        sendResponse(result);
      }).catch((error) => {
        console.error('自动填写错误:', error);
        sendResponse({ success: false, error: error.message });
      });
      
      return true; // 保持消息通道开放
    }
    
    return true;
  });
  
  // === 新方案：全局事件拦截器 ===
  
  // 启用全局事件拦截
  function enableGlobalEventBlocker() {
    // 如果已经启用，先清理
    if (globalEventBlocker) {
      disableGlobalEventBlocker();
    }
    
    // 创建事件拦截函数
    globalEventBlocker = function(event) {
      if (!isRecording) return;
      
      // 阻止所有默认行为和事件传播
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      
      // 只在click事件时记录按钮
      if (event.type === 'click') {
        // 获取点击位置的元素
        const clickedElement = event.target;
        if (clickedElement) {
          handleButtonClick(event);
        }
      }
      
      return false;
    };
    
    // 要拦截的所有事件类型
    const eventTypes = [
      'click', 'dblclick', 'mousedown', 'mouseup', 'mousemove',
      'touchstart', 'touchend', 'touchmove',
      'pointerdown', 'pointerup', 'pointermove',
      'keydown', 'keyup', 'keypress',
      'submit', 'change', 'input',
      'contextmenu', 'dragstart', 'drop'
    ];
    
    // 在捕获阶段以最高优先级拦截所有事件
    eventTypes.forEach(eventType => {
      document.addEventListener(eventType, globalEventBlocker, {
        capture: true,  // 捕获阶段
        passive: false  // 允许preventDefault
      });
      
      // 同时在document.documentElement上也添加监听器（双重保险）
      if (document.documentElement) {
        document.documentElement.addEventListener(eventType, globalEventBlocker, {
          capture: true,
          passive: false
        });
      }
    });
    
    // 添加CSS样式来视觉上提示用户
    addRecordingStyles();
    
    console.log('全局事件拦截已启用');
  }
  
  // 禁用全局事件拦截
  function disableGlobalEventBlocker() {
    if (!globalEventBlocker) return;
    
    const eventTypes = [
      'click', 'dblclick', 'mousedown', 'mouseup', 'mousemove',
      'touchstart', 'touchend', 'touchmove',
      'pointerdown', 'pointerup', 'pointermove',
      'keydown', 'keyup', 'keypress',
      'submit', 'change', 'input',
      'contextmenu', 'dragstart', 'drop'
    ];
    
    // 移除所有事件监听器
    eventTypes.forEach(eventType => {
      document.removeEventListener(eventType, globalEventBlocker, true);
      if (document.documentElement) {
        document.documentElement.removeEventListener(eventType, globalEventBlocker, true);
      }
    });
    
    globalEventBlocker = null;
    
    // 移除CSS样式
    removeRecordingStyles();
    
    console.log('全局事件拦截已禁用');
  }
  
  // 添加记录模式样式
  function addRecordingStyles() {
    // 移除现有的样式
    removeRecordingStyles();
    
    const style = document.createElement('style');
    style.id = 'button-recorder-styles';
    style.textContent = `
      /* 改变鼠标样式提示用户处于记录模式 */
      * {
        cursor: crosshair !important;
      }
      
      /* 可选：添加半透明遮罩提示 */
      body::before {
        content: '' !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        background: rgba(255, 68, 68, 0.03) !important;
        pointer-events: none !important;
        z-index: 2147483646 !important;
      }
    `;
    document.head.appendChild(style);
  }
  
  // 移除记录模式样式
  function removeRecordingStyles() {
    const style = document.getElementById('button-recorder-styles');
    if (style) {
      style.remove();
    }
  }
  
  // 清除所有已记录标记
  function clearRecordedMarks() {
    const recordedElements = document.querySelectorAll('[data-recorded="true"]');
    recordedElements.forEach(element => {
      element.removeAttribute('data-recorded');
    });
  }
  
  // 更新录制状态显示
  function updateRecordingStatus() {
    // 移除现有的状态指示器
    const existingIndicator = document.getElementById('button-recorder-indicator');
    if (existingIndicator) {
      existingIndicator.remove();
    }
    
    if (isRecording) {
      // 创建录制状态指示器
      const indicator = document.createElement('div');
      indicator.id = 'button-recorder-indicator';
      indicator.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(45deg, #ff4444, #ff6666);
        color: white;
        padding: 12px 18px;
        border-radius: 8px;
        font-size: 14px;
        z-index: 10000;
        font-family: Arial, sans-serif;
        box-shadow: 0 4px 15px rgba(255, 68, 68, 0.4);
        pointer-events: none;
        border: 2px solid rgba(255, 255, 255, 0.3);
        animation: recordingPulse 2s infinite;
      `;
      
      // 添加脉冲动画
      if (!document.getElementById('recording-styles')) {
        const style = document.createElement('style');
        style.id = 'recording-styles';
        style.textContent = `
          @keyframes recordingPulse {
            0%, 100% { 
              box-shadow: 0 4px 15px rgba(255, 68, 68, 0.4);
              transform: scale(1);
            }
            50% { 
              box-shadow: 0 4px 25px rgba(255, 68, 68, 0.8);
              transform: scale(1.02);
            }
          }
        `;
        document.head.appendChild(style);
      }
      
      indicator.innerHTML = '🔴 <strong>记录模式</strong><br><small>点击按钮将被记录而非执行</small>';
      document.body.appendChild(indicator);
      
      // 5秒后自动隐藏指示器
      setTimeout(() => {
        if (indicator.parentNode) {
          indicator.remove();
        }
      }, 5000);
    }
  }
  
  // 获取按钮的文本内容
  function getButtonText(element) {
    let text = '';
    
    // 尝试多种方式获取按钮文本
    if (element.textContent && element.textContent.trim()) {
      text = element.textContent.trim();
    } else if (element.value && element.value.trim()) {
      text = element.value.trim();
    } else if (element.getAttribute('aria-label')) {
      text = element.getAttribute('aria-label');
    } else if (element.getAttribute('title')) {
      text = element.getAttribute('title');
    } else {
      // 查找子元素中的文本
      const textElement = element.querySelector('span, div, p, h1, h2, h3, h4, h5, h6');
      if (textElement && textElement.textContent.trim()) {
        text = textElement.textContent.trim();
      }
    }
    
    // 限制文本长度
    if (text.length > 100) {
      text = text.substring(0, 100) + '...';
    }
    
    return text || '未命名按钮';
  }
  
  // 获取链接地址
  function getButtonLink(element) {
    let url = '';
    
    // 如果元素本身有href属性
    if (element.href) {
      url = element.href;
    } else {
      // 查找父元素中的链接
      const linkElement = element.closest('a[href]');
      if (linkElement) {
        url = linkElement.href;
      } else {
        // 查找子元素中的链接
        const childLink = element.querySelector('a[href]');
        if (childLink) {
          url = childLink.href;
        }
      }
    }
    
    return url || window.location.href;
  }
  
  // 处理按钮点击
  function handleButtonClick(event) {
    if (!isRecording) return;
    
    const element = event.target;
    const clickedElement = findClickableElement(element);
    
    if (!clickedElement) return;
    
    // 在记录模式下立即阻止所有行为
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    
    // 返回false以进一步阻止事件
    if (event.returnValue !== undefined) {
      event.returnValue = false;
    }
    
    // 防止重复记录
    if (clickedElement.dataset.recorded) {
      showNotification('该按钮已记录过', 'warning');
      return false;
    }
    clickedElement.dataset.recorded = 'true';
    
    const buttonText = getButtonText(clickedElement);
    const buttonLink = getButtonLink(clickedElement);
    const pageTitle = document.title;
    
    // 立即发送数据到后台脚本（不等待高亮效果）
    chrome.runtime.sendMessage({
      action: 'saveButtonData',
      text: buttonText,
      url: buttonLink,
      pageTitle: pageTitle
    }, (response) => {
      if (response && response.success) {
        console.log(`已记录按钮: ${buttonText} -> ${buttonLink}`);
        
        // 立即显示记录成功的提示
        showNotification(`✅ 已记录: ${buttonText}`, 'success');
        
        // 在数据保存成功后再进行高亮显示
        highlightElement(clickedElement);
      } else {
        // 如果保存失败，也显示提示但不高亮
        showNotification(`❌ 记录失败: ${buttonText}`, 'error');
      }
    });
    
    return false;
  }
  
  // 查找可点击元素（包括父元素）
  function findClickableElement(element) {
    let current = element;
    let depth = 0;
    const maxDepth = 5; // 最多向上查找5层
    
    while (current && depth < maxDepth) {
      if (isClickableElement(current)) {
        return current;
      }
      current = current.parentElement;
      depth++;
    }
    
    return null;
  }
  
  // 检查是否是可点击元素
  function isClickableElement(element) {
    if (!element || !element.tagName) return false;
    
    const tagName = element.tagName.toLowerCase();
    const type = element.type ? element.type.toLowerCase() : '';
    const role = element.getAttribute('role');
    const cursor = window.getComputedStyle(element).cursor;
    
    return (
      // 标准按钮和链接
      tagName === 'button' ||
      tagName === 'a' ||
      type === 'button' ||
      type === 'submit' ||
      type === 'reset' ||
      
      // 具有按钮角色的元素
      role === 'button' ||
      role === 'link' ||
      role === 'menuitem' ||
      role === 'tab' ||
      
      // 有点击事件的元素
      element.onclick !== null ||
      element.getAttribute('onclick') !== null ||
      
      // 鼠标指针为pointer的元素
      cursor === 'pointer' ||
      
      // 具有特定类名的元素（常见的按钮类名）
      element.className.includes('btn') ||
      element.className.includes('button') ||
      element.className.includes('link') ||
      element.className.includes('click')
    );
  }
  
  // 高亮显示元素
  function highlightElement(element) {
    const originalBackground = element.style.backgroundColor;
    const originalOutline = element.style.outline;
    const originalTransition = element.style.transition;
    
    element.style.backgroundColor = '#90EE90';
    element.style.outline = '2px solid #4CAF50';
    element.style.transition = 'all 0.2s ease';
    
    // 减少高亮时间，让用户感觉更加即时
    setTimeout(() => {
      element.style.backgroundColor = originalBackground;
      element.style.outline = originalOutline;
      element.style.transition = originalTransition;
    }, 800);
  }
  
  // 显示通知
  function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    
    let backgroundColor;
    switch(type) {
      case 'success':
        backgroundColor = '#4CAF50';
        break;
      case 'warning':
        backgroundColor = '#ff9800';
        break;
      case 'error':
        backgroundColor = '#f44336';
        break;
      default:
        backgroundColor = '#2196F3';
    }
    
    notification.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: ${backgroundColor};
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 14px;
      z-index: 10001;
      font-family: Arial, sans-serif;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      max-width: 350px;
      text-align: center;
      animation: slideUp 0.3s ease;
    `;
    
    // 添加动画样式
    if (!document.getElementById('notification-styles')) {
      const style = document.createElement('style');
      style.id = 'notification-styles';
      style.textContent = `
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateX(-50%) translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
      if (notification.parentNode) {
        notification.remove();
      }
    }, 3000);
  }
  
  // 页面加载完成后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      // 扩展已加载
    });
  }
  
  // ===== 填写模式相关函数 =====
  
  // 显示填写模式指示器
  function showFillModeIndicator() {
    // 移除现有的指示器
    hideFillModeIndicator();
    
    const indicator = document.createElement('div');
    indicator.id = 'fill-mode-indicator';
    indicator.style.cssText = `
      position: fixed;
      top: 60px;
      right: 20px;
      background: linear-gradient(45deg, #f39c12, #e67e22);
      color: white;
      padding: 12px 18px;
      border-radius: 8px;
      font-size: 14px;
      z-index: 10000;
      font-family: Arial, sans-serif;
      box-shadow: 0 4px 15px rgba(243, 156, 18, 0.4);
      pointer-events: none;
      border: 2px solid rgba(255, 255, 255, 0.3);
      animation: fillModePulse 2s infinite;
    `;
    
    // 添加动画样式（如果还没有的话）
    if (!document.getElementById('fill-mode-styles')) {
      const style = document.createElement('style');
      style.id = 'fill-mode-styles';
      style.textContent = `
        @keyframes fillModePulse {
          0%, 100% { 
            box-shadow: 0 4px 15px rgba(243, 156, 18, 0.4);
            transform: scale(1);
          }
          50% { 
            box-shadow: 0 4px 25px rgba(243, 156, 18, 0.8);
            transform: scale(1.02);
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    indicator.innerHTML = `🟡 <strong>填写模式</strong><br><small>快捷键：${fillShortcutKey} (${currentFillIndex + 1}/${fillRecords.length})</small>`;
    document.body.appendChild(indicator);
  }
  
  // 隐藏填写模式指示器
  function hideFillModeIndicator() {
    const indicator = document.getElementById('fill-mode-indicator');
    if (indicator) {
      indicator.remove();
    }
  }
  
  // 更新填写模式指示器
  function updateFillModeIndicator() {
    if (isFillMode) {
      const indicator = document.getElementById('fill-mode-indicator');
      if (indicator) {
        indicator.innerHTML = `🟡 <strong>填写模式</strong><br><small>快捷键：${fillShortcutKey} (${currentFillIndex + 1}/${fillRecords.length})</small>`;
      }
    }
  }
  
  // 查找当前焦点的输入框
  function getCurrentInputElement() {
    const activeElement = document.activeElement;
    
    // 检查是否是输入元素
    if (activeElement && (
      activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.contentEditable === 'true' ||
      activeElement.contentEditable === true
    )) {
      return activeElement;
    }
    
    return null;
  }
  
  // 执行填写操作
  async function performFill() {
    if (!isFillMode || fillRecords.length === 0) {
      return;
    }
    
    const inputElement = getCurrentInputElement();
    if (!inputElement) {
      showNotification('请先点击要填写的输入框', 'warning');
      return;
    }
    
    if (currentFillIndex >= fillRecords.length) {
      showNotification('所有内容已填写完毕', 'info');
      return;
    }
    
    const record = fillRecords[currentFillIndex];
    const textToFill = `${record.text}\n${record.url}`; // 填写按钮文本和链接，用单个换行分隔
    
    try {
      // 使用智能填写方法
      await smartFillInput(inputElement, textToFill);
      
      showNotification(`已填写: ${record.text}`, 'success');
      
      // 移动到下一个位置
      currentFillIndex++;
      updateFillModeIndicator();
      
      // 通知sidepanel更新位置
      chrome.runtime.sendMessage({
        action: 'updateFillIndex',
        index: currentFillIndex
      });
      
    } catch (error) {
      showNotification('填写失败，请手动输入', 'error');
      console.error('填写失败:', error);
    }
  }
  
  // 智能填写输入框（支持各种类型的输入元素）
  async function smartFillInput(element, text) {
    if (!element) return;
    
    // 确保元素获得焦点
    element.focus();
    await sleep(50);
    
    // 标准INPUT和TEXTAREA元素
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
      element.value = '';
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.value = text;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    
    // contentEditable元素 - 使用模拟粘贴方法
    if (element.contentEditable === 'true' || element.contentEditable === true) {
      // 清空内容
      clearContentEditableElement(element);
      await sleep(30);
      
      element.focus();
      
      // 创建并触发粘贴事件
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);
      
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: clipboardData
      });
      
      element.dispatchEvent(pasteEvent);
      
      // 等待事件处理
      await sleep(30);
      
      return;
    }
    
    throw new Error('不支持的输入元素类型');
  }
  
  // 清空contentEditable元素
  function clearContentEditableElement(element) {
    // 选中所有内容
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.removeAllRanges();
    selection.addRange(range);
    
    // 删除选中的内容
    document.execCommand('delete');
    
    // 或者直接清空（备用方法）
    if (element.textContent) {
      element.innerHTML = '';
    }
  }
  
  // 检查快捷键匹配
  function matchesShortcut(event) {
    const key = event.key;
    const ctrl = event.ctrlKey;
    const alt = event.altKey;
    const shift = event.shiftKey;
    const meta = event.metaKey;
    
    // 处理预设快捷键
    switch (fillShortcutKey) {
      case 'F2':
        return key === 'F2' && !ctrl && !alt && !shift && !meta;
      case 'F3':
        return key === 'F3' && !ctrl && !alt && !shift && !meta;
      case 'F4':
        return key === 'F4' && !ctrl && !alt && !shift && !meta;
      case 'ctrl+shift+f':
        return key.toLowerCase() === 'f' && ctrl && shift && !alt && !meta;
      case 'alt+f':
        return key.toLowerCase() === 'f' && alt && !ctrl && !shift && !meta;
      default:
        // 处理自定义快捷键
        return matchesCustomShortcut(event, fillShortcutKey);
    }
  }
  
  // 匹配自定义快捷键
  function matchesCustomShortcut(event, shortcutString) {
    if (!shortcutString) {
      return false;
    }
    
    // 如果没有+号，说明是单个按键
    if (!shortcutString.includes('+')) {
      const keyMatch = isKeyMatch(shortcutString, event);
      const noModifiers = !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
      return keyMatch && noModifiers;
    }
    
    const parts = shortcutString.split('+');
    const targetKey = parts[parts.length - 1];
    const currentKey = event.key;
    
    // 检查按键是否匹配（支持物理按键匹配）
    const keyMatches = isKeyMatch(targetKey, event);
    
    if (!keyMatches) {
      return false;
    }
    
    // 检查修饰键，兼容Mac和PC的命名
    const requiredCtrl = parts.includes('Ctrl');
    const requiredAlt = parts.includes('Alt') || parts.includes('Option'); // Mac兼容
    const requiredShift = parts.includes('Shift');
    const requiredMeta = parts.includes('Meta') || parts.includes('Cmd') || parts.includes('Win'); // Mac兼容
    
    return event.ctrlKey === requiredCtrl &&
           event.altKey === requiredAlt &&
           event.shiftKey === requiredShift &&
           event.metaKey === requiredMeta;
  }
  
  // 检查按键是否匹配，支持物理按键匹配
  function isKeyMatch(targetKey, event) {
    const currentKey = event.key;
    const currentCode = event.code;
    
    // 传统的event.key匹配
    if (currentKey.toLowerCase() === targetKey.toLowerCase() || currentKey === targetKey) {
      return true;
    }
    
    // 物理按键匹配 - 将event.code转换为我们的格式并匹配
    const physicalKey = getPhysicalKeyNameFromCode(currentCode, currentKey);
    if (physicalKey === targetKey) {
      return true;
    }
    
    // 特殊情况：单个字母键匹配
    if (targetKey.length === 1 && currentCode.startsWith('Key')) {
      const codeKey = currentCode.substring(3).toUpperCase();
      if (codeKey === targetKey.toUpperCase()) {
        return true;
      }
    }
    
    return false;
  }
  
  // 将物理按键代码转换为键名（与sidepanel.js保持一致）
  function getPhysicalKeyNameFromCode(code, fallbackKey) {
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
    
    if (specialKeys[code]) {
      return specialKeys[code];
    }
    
    // 回退到清理后的fallback key
    let cleanKey = fallbackKey;
    if (cleanKey.length === 1) {
      cleanKey = cleanKey.toUpperCase();
    }
    
    return cleanKey;
  }
  
  // 监听快捷键
  document.addEventListener('keydown', (event) => {
    if (!isFillMode) return;
    
    if (matchesShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      performFill();
    }
  }, true);
  
  // ===== 自动填写所有内容相关函数 =====
  
  // 获取页面上所有的输入元素
  function getAllInputElements() {
    const inputs = [];
    
    // 标准输入元素
    const textInputs = document.querySelectorAll('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="search"], input:not([type]), textarea');
    textInputs.forEach(input => {
      // 检查元素是否可见且可编辑
      if (isElementVisible(input) && !input.disabled && !input.readOnly) {
        inputs.push(input);
      }
    });
    
    // contentEditable元素
    const editableElements = document.querySelectorAll('[contenteditable="true"]');
    editableElements.forEach(element => {
      if (isElementVisible(element)) {
        inputs.push(element);
      }
    });
    
    console.log(`找到 ${inputs.length} 个可填写的输入框`);
    return inputs;
  }
  
  // 检查元素是否可见
  function isElementVisible(element) {
    if (!element) return false;
    
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return false;
    }
    
    return true;
  }
  
  // 执行自动填写所有内容
  async function performAutoFillAll() {
    if (!fillRecords || fillRecords.length === 0) {
      showNotification('没有可填写的记录', 'warning');
      return { success: false, error: '没有可填写的记录' };
    }
    
    // 获取所有输入元素
    const allInputs = getAllInputElements();
    
    if (allInputs.length === 0) {
      showNotification('页面上没有找到可填写的输入框', 'warning');
      return { success: false, error: '没有找到输入框' };
    }
    
    // 确定起始位置
    let startInputIndex = 0;
    const currentFocusedElement = document.activeElement;
    
    // 如果当前有焦点的输入框，从该输入框开始
    if (currentFocusedElement && allInputs.includes(currentFocusedElement)) {
      startInputIndex = allInputs.indexOf(currentFocusedElement);
      console.log(`从当前焦点的输入框开始填写，位置: ${startInputIndex}`);
    } else {
      console.log('从第一个输入框开始填写');
    }
    
    let filledCount = 0;
    let inputIndex = startInputIndex;
    
    showNotification(`开始自动填写，共 ${allInputs.length} 个输入框`, 'info');
    
    // 依次填写每个输入框
    for (let i = 0; i < allInputs.length && currentFillIndex < fillRecords.length; i++) {
      const input = allInputs[inputIndex];
      
      try {
        // 滚动到元素可见位置
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        
        // 等待滚动完成
        await sleep(200);
        
        // 调用完整的填写流程
        await performFillForAutoFill(input);
        
        filledCount++;
        
        // 移动到下一个输入框
        inputIndex = (inputIndex + 1) % allInputs.length;
        
        // 等待一段时间再填写下一个
        await sleep(300);
        
      } catch (error) {
        console.error(`填写输入框 ${i} 时出错:`, error);
        // 继续填写下一个
        inputIndex = (inputIndex + 1) % allInputs.length;
      }
    }
    
    // 显示完成通知
    if (filledCount > 0) {
      showNotification(`✅ 自动填写完成！共填写 ${filledCount} 个输入框`, 'success');
    } else {
      showNotification('没有成功填写任何内容', 'warning');
    }
    
    // 通知sidepanel更新位置
    chrome.runtime.sendMessage({
      action: 'updateFillIndex',
      index: currentFillIndex
    });
    
    return { 
      success: true, 
      filledCount: filledCount,
      totalInputs: allInputs.length,
      recordsUsed: filledCount
    };
  }
  
  // 为自动填写执行单次填写操作（调用完整的填写流程）
  async function performFillForAutoFill(inputElement) {
    if (!inputElement || currentFillIndex >= fillRecords.length) {
      return;
    }
    
    const record = fillRecords[currentFillIndex];
    const textToFill = `${record.text}\n${record.url}`;
    
    try {
      // 使用智能填写方法
      await smartFillInput(inputElement, textToFill);
      
      // 移动到下一条记录
      currentFillIndex++;
      
    } catch (error) {
      console.error('填写失败:', error);
      throw error;
    }
  }
  
  // 延迟函数
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  // 页面卸载时清理
  window.addEventListener('beforeunload', () => {
    const indicator = document.getElementById('button-recorder-indicator');
    if (indicator) {
      indicator.remove();
    }
    
    const fillIndicator = document.getElementById('fill-mode-indicator');
    if (fillIndicator) {
      fillIndicator.remove();
    }
    
    // 清理全局事件拦截器
    disableGlobalEventBlocker();
  });
  
})();