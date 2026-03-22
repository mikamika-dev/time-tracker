/**
 * タイムトラッカー アプリケーション
 * 状態（State）を単一の真実の情報源（Single Source of Truth）とし、
 * 状態の変更に合わせて画面（View）を再描画する設計アプローチを取ります。
 */

// --- State (状態管理) ---

// レコードの配列。各レコードは { id, startTime, endTime, task, isNew } の形式
let records = [];

// 一意なIDを生成するヘルパー関数
function generateId() {
    return 'id_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
}

// 初期状態のセットアップ
function initState() {
    records = [];
    addNewEmptyRecord();
}

// 新しい空のレコード（未確定行）を追加する
function addNewEmptyRecord() {
    let lastEndTime = '';
    // 既存の確定済みレコードから最後の終了時間を取得する
    const committedRecords = records.filter(r => !r.isNew);
    if (committedRecords.length > 0) {
        lastEndTime = committedRecords[committedRecords.length - 1].endTime;
    }

    records.push({
        id: generateId(),
        startTime: lastEndTime,
        endTime: '',
        task: '',
        isNew: true // 編集中・未確定の新しい行であることを示すフラグ
    });
}

// --- Action (状態の更新処理) ---

// レコードの任意のフィールドを更新する
function updateRecord(id, field, value) {
    const record = records.find(r => r.id === id);
    if (!record) return;

    record[field] = value;

    // もし変更されたレコードが「新しい行（未確定）」で、何らかの入力があった場合、
    // それを確定済みに格上げし、末尾に新たな空行を追加する
    if (record.isNew && (record.startTime !== '' || record.endTime !== '' || record.task !== '')) {
        record.isNew = false;
        addNewEmptyRecord();
    }
}

// レコードを削除する
function deleteRecord(id) {
    records = records.filter(r => r.id !== id);
}

// --- View (画面の描画処理) ---

// isRenderingフラグ: rendering中の不要なイベント発火を避けるため
let isRendering = false;

// isComposingフラグ: 日本語入力（IME）中の再描画を防ぐため
let isComposing = false;

// 現在の State (records) に基づいて一覧を完全再描画する
function render() {
    isRendering = true;
    const recordList = document.getElementById('recordList');
    const template = document.getElementById('row-template');
    
    // 現在フォーカスが当たっている要素の情報を保持する（再描画後にフォーカスを復元するため）
    const activeElement = document.activeElement;
    let focusInfo = null;
    if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
        const row = activeElement.closest('.record-row');
        if (row) {
            focusInfo = {
                id: row.dataset.id,
                className: activeElement.className,
                selectionStart: activeElement.selectionStart,
                selectionEnd: activeElement.selectionEnd
            };
        }
    }

    // リストを一旦空にする
    recordList.innerHTML = '';

    // レコードごとにDOMを生成して追加
    records.forEach(record => {
        // templateの中身をクローン
        const clone = template.content.cloneNode(true);
        const rowDiv = clone.querySelector('.record-row');
        
        // 紐付けるIDをdatasetに持たせる（イベントハンドリングで使用）
        rowDiv.dataset.id = record.id;

        // クラスや属性の設定
        if (record.isNew) {
            rowDiv.classList.add('new-row');
            // 未確定行には削除ボタンを表示しない（CSSで制御する代わりに要素を削除）
            const deleteBtn = clone.querySelector('.btn-delete-row');
            if (deleteBtn) deleteBtn.remove();
        }
        
        if (record.task === '休憩') {
            rowDiv.classList.add('rest');
        }

        // 入力値の反映
        const inputStart = clone.querySelector('.input-start');
        const inputEnd = clone.querySelector('.input-end');
        const inputTask = clone.querySelector('.input-task');

        inputStart.value = record.startTime;
        inputEnd.value = record.endTime;
        inputTask.value = record.task;

        recordList.appendChild(clone);
    });

    // フォーカスの復元
    if (focusInfo) {
        const targetRow = recordList.querySelector(`.record-row[data-id="${focusInfo.id}"]`);
        if (targetRow) {
            const classNameToFind = focusInfo.className.trim().split(' ').join('.');
            const targetInput = targetRow.querySelector(`.${classNameToFind}`);
            if (targetInput) {
                targetInput.focus();
                // カーソル位置（選択範囲）を正確に復元する
                if (targetInput.tagName === 'TEXTAREA' || targetInput.type === 'text') {
                    targetInput.setSelectionRange(focusInfo.selectionStart, focusInfo.selectionEnd);
                }
                
                // textareaの場合は高さを調整
                if (targetInput.tagName === 'TEXTAREA') {
                    adjustTextareaHeight(targetInput);
                }
            }
        }
    }
    
    // 全てのtextareaの高さを調整
    recordList.querySelectorAll('.input-task').forEach(adjustTextareaHeight);
    
    isRendering = false;
}

// --- Utility (便利関数) ---

// 現在時刻を HH:MM 形式で取得
function getCurrentTimeStr() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

/**
 * textareaの高さを内容に合わせて自動調整する
 */
function adjustTextareaHeight(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
}

// CSVダウンロード処理
function exportCSV() {
    // 確定済みの行のみを対象とする
    const exportRecords = records.filter(r => !r.isNew);
    
    if (exportRecords.length === 0) {
        alert('ダウンロードするデータがありません。');
        return;
    }

    // BOMを追加してExcelでの文字化けを防ぐ
    let csvContent = '\uFEFF開始時刻,終了時刻,タスク内容\n';

    exportRecords.forEach(record => {
        // ダブルクォートをエスケープし、値全体をダブルクォートで囲む
        let task = record.task || '';
        task = '"' + task.replace(/"/g, '""') + '"';

        csvContent += `${record.startTime || ''},${record.endTime || ''},${task}\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const now = new Date();
    const dateStr = now.getFullYear() +
        String(now.getMonth() + 1).padStart(2, '0') +
        String(now.getDate()).padStart(2, '0');

    const link = document.createElement('a');
    link.href = url;
    link.download = `time_tracker_${dateStr}.csv`;
    link.style.display = 'none';

    document.body.appendChild(link);
    link.click();

    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// --- Event Listeners (イベント登録) ---

function setupEventListeners() {
    const recordList = document.getElementById('recordList');
    
    // イベントデリゲーション: recordList 内のイベントを全てここでキャッチする

    // 1. 各種ボタンのクリックイベント
    recordList.addEventListener('click', (e) => {
        const row = e.target.closest('.record-row');
        if (!row) return;
        
        const id = row.dataset.id;
        
        // 「開始の現在時刻」ボタン
        if (e.target.classList.contains('btn-set-start')) {
            updateRecord(id, 'startTime', getCurrentTimeStr());
            render();
        }
        // 「終了の現在時刻」ボタン
        else if (e.target.classList.contains('btn-set-end')) {
            updateRecord(id, 'endTime', getCurrentTimeStr());
            render();
        }
        // 「休憩」ボタン
        else if (e.target.classList.contains('btn-set-rest')) {
            updateRecord(id, 'task', '休憩');
            render();
        }
        // 「削除」ボタン
        else if (e.target.classList.contains('btn-delete-row')) {
            deleteRecord(id);
            render();
        }
    });

    // IME入力（日本語入力など）の開始と終了を検知
    recordList.addEventListener('compositionstart', () => {
        isComposing = true;
    });

    recordList.addEventListener('compositionend', (e) => {
        isComposing = false;
        
        if (isRendering) return;
        
        const row = e.target.closest('.record-row');
        if (!row) return;
        
        const id = row.dataset.id;
        if (e.target.classList.contains('input-task')) {
            updateRecord(id, 'task', e.target.value);
            adjustTextareaHeight(e.target); // 高さを調整
            render();
        }
    });

    // 2. 入力フィールドの変更イベント (input)
    recordList.addEventListener('input', (e) => {
        if (isRendering) return; // 描画中のイベント発火は無視
        
        const row = e.target.closest('.record-row');
        if (!row) return;
        
        const id = row.dataset.id;

        if (e.target.classList.contains('input-start')) {
            updateRecord(id, 'startTime', e.target.value);
            render();
        }
        else if (e.target.classList.contains('input-end')) {
            updateRecord(id, 'endTime', e.target.value);
            render();
        }
        else if (e.target.classList.contains('input-task')) {
            updateRecord(id, 'task', e.target.value);
            adjustTextareaHeight(e.target); // 入力に合わせて高さを調整
            
            // 日本語入力（IME変換）中は再描画をスキップし、入力途中でDOMが再構築されて文字入力がおかしくなるのを防ぐ
            if (!isComposing && !e.isComposing) {
                render();
            }
        }
    });

    // CSVダウンロードボタン
    const btnDownload = document.getElementById('btnDownload');
    if(btnDownload) {
        btnDownload.addEventListener('click', exportCSV);
    }
}

// --- Initialization (初期化処理) ---

window.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    initState();
    
    // 一番最初の行の開始時間のみ現在時刻を入れておく処理
    if (records.length > 0) {
        updateRecord(records[0].id, 'startTime', getCurrentTimeStr());
    }
    
    render();
});
