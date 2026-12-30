// © 2025 Sharon Aicler (saichler@gmail.com)
//
// Layer 8 Ecosystem is licensed under the Apache License, Version 2.0.
// You may obtain a copy of the License at:
//
//     http://www.apache.org/licenses/LICENSE-2.0

// L8ChatFiles - attachments (ChatAttachment): a file travels in its message,
// and the server stores it. Messages are listed without their files' content;
// a read of one message by its ID returns it.

(function() {
    'use strict';

    // read returns the ChatAttachment of a file the user picked, with its content.
    function read(file) {
        return Layer8FileUpload.readFile(file).then(function(content) {
            if (!content) throw new Error(file.name + ' is empty');
            return { attachmentId: L8ChatApi.ids.uuid4(), fileName: file.name, fileSize: file.size,
                mimeType: file.type || 'application/octet-stream', content: content };
        });
    }

    // download reads the message with its files and saves the index-th one.
    function download(message, index, session) {
        session.api.query('msg', 'select * from ChatMessage where conversationId=' + message.conversationId +
            ' and messageId=' + message.messageId).then(function(list) {
                var a = list[0] && list[0].attachments && list[0].attachments[index];
                if (!a || !a.content) throw new Error('The file was not returned');
                Layer8FileUpload.saveFile(a.content, a.mimeType, a.fileName);
            }).catch(session.report());
    }

    // chips renders a message's attachments, each with a Download action.
    function chips(message, session) {
        var box = document.createElement('div');
        box.className = 'l8chat-attachments';
        message.attachments.forEach(function(a, i) {
            var chip = document.createElement('span');
            chip.className = 'l8chat-chip';
            var size = a.fileSize ? ' (' + Layer8FileUpload.formatSize(Number(a.fileSize)) + ')' : '';
            chip.textContent = (a.fileName || 'file') + size + ' ';
            var button = document.createElement('button');
            button.className = 'l8chat-chip-action';
            button.textContent = 'Download';
            button.addEventListener('click', function() { download(message, i, session); });
            chip.appendChild(button);
            box.appendChild(chip);
        });
        return box;
    }

    window.L8ChatFiles = {
        read: read,
        chips: chips
    };
})();
